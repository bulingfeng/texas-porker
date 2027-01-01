import { openAccounts } from "./accounts.js";
import {
  randomBytes,
  randomUUID,
  randomInt,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  mkdirSync,
  chmodSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { promisify } from "node:util";
const derive = promisify(scrypt);
const newSalt = () => randomBytes(16).toString("hex");
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function accessControl(disconnect) {
  const dir =
    process.env.POCKETLAB_DATA ||
    fileURLToPath(new URL("../.pocketlab/", import.meta.url));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const credentials = join(dir, "admin-password");
  chmodSync(dir, 0o700);
  const db = openAccounts(dir);
  if (!db.admin()) {
    if (!existsSync(credentials))
      writeFileSync(credentials, randomBytes(18).toString("base64url") + "\n", {
        flag: "wx",
        mode: 0o600,
      });
    const password = readFileSync(credentials, "utf8").trim();
    if (!password) throw Error("管理密码不能为空");
    const salt = newSalt();
    db.setAdmin(salt, scryptSync(password, salt, 32).toString("hex"));
  }
  const attempts = new Map();
  function limited(key) {
    const now = Date.now();
    let item = attempts.get(key);
    if (!item || now >= item.until) {
      if (attempts.size >= 1024 && !item) return true;
      attempts.set(key, (item = { count: 0, until: now + 60000 }));
    }
    return ++item.count > 10;
  }
  let pending = 0;
  async function digest(password, salt) {
    pending++;
    try {
      return await derive(password, salt, 32);
    } finally {
      pending--;
    }
  }
  const sessions = new Map(),
    streams = new Map();
  const cookie = (req, role) =>
    req.headers.cookie
      ?.split(/; */)
      .find((s) => s.startsWith(role + "="))
      ?.slice(role.length + 1);
  function revoke(token, reason) {
    if (!sessions.delete(token)) return;
    for (const [res, id] of streams)
      if (id === token) {
        res.end("data: " + JSON.stringify({ error: reason }) + "\n\n");
        streams.delete(res);
      }
    disconnect(token);
  }
  function login(req, res, role, id, guest = false) {
    revoke(cookie(req, role), "会话已结束，请重新进入");
    const token = randomBytes(32).toString("hex");
    if (id)
      sessions.set(token, { id, role, guest, expires: Date.now() + 86400000 });
    const path = role === "pl2Admin" ? "/api/admin" : "/";
    res.setHeader(
      "Set-Cookie",
      role +
        "=" +
        token +
        "; Path=" +
        path +
        "; HttpOnly; SameSite=Strict; Max-Age=" +
        (id ? 86400 : 0),
    );
  }
  function session(req, role = "pl2Player") {
    const token = cookie(req, role);
    const item = sessions.get(token);
    if (item?.role === role && item.expires > Date.now()) return token;
  }
  setInterval(() => {
    for (const [key, item] of attempts)
      if (Date.now() >= item.until) attempts.delete(key);
    for (const [token, item] of sessions)
      if (item.expires <= Date.now()) revoke(token, "登录已过期");
    for (const res of streams.keys()) res.write(": heartbeat\n\n");
  }, 15000).unref();
  async function api(req, res, path) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const reply = (body = { ok: true }, status = 200) =>
      res.writeHead(status).end(JSON.stringify(body));
    const fail = (error, status = 400) => reply({ error }, status);
    const admin = path.startsWith("/api/admin/");
    if (admin && path !== "/api/admin/login" && !session(req, "pl2Admin"))
      return fail("请登录后台", 401);
    if (req.method === "GET") {
      if (path === "/api/admin/state") {
        const { url, model, key } = db.model();
        return reply({
          users: db.users(),
          model: { url, model, hasKey: !!key },
        });
      }
      const token = session(req);
      if (!token) return fail("请先登录", 401);
      const { id, guest } = sessions.get(token);
      if (path === "/api/model-status") {
        if (guest) return fail("请先登录", 403);
        const { url, model, key } = db.model();
        return reply({
          configured: [url, model, key].every((v) => !!v.trim()),
        });
      }
      const info = guest
        ? { id, name: "访客", guest: true }
        : { id, name: db.player(id).name };
      if (path === "/api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write("data: " + JSON.stringify(info) + "\n\n");
        streams.set(res, token);
        res.on("close", () => streams.delete(res));
        return;
      }
      if (path === "/api/me") return reply(info);
      return fail("无此接口", 404);
    }
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail("请求格式错误");
    let data;
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 8192) return fail("请求过大", 413);
      }
      data = JSON.parse(body || "{}");
      if (!data || typeof data !== "object") return fail("请求格式错误");
    } catch {
      return fail("请求格式错误");
    }
    if (admin && path !== "/api/admin/login" && !session(req, "pl2Admin"))
      return fail("请登录后台", 401);
    const field = (k) => (typeof data[k] === "string" ? data[k].trim() : "");
    if (
      pending >= 4 &&
      [
        "/api/register",
        "/api/login",
        "/api/admin/login",
        "/api/admin/password",
      ].includes(path)
    )
      return fail("请稍后再试", 429);
    switch (path) {
      case "/api/admin/login": {
        if (limited("admin")) return fail("请稍后再试", 429);
        const { salt, hash } = db.admin();
        if (
          typeof data.password !== "string" ||
          !timingSafeEqual(
            await digest(data.password, salt),
            Buffer.from(hash, "hex"),
          )
        )
          return fail("管理密码错误", 401);
        attempts.delete("admin");
        rmSync(credentials, { force: true });
        login(req, res, "pl2Admin", "admin");
        break;
      }
      case "/api/admin/logout":
        login(req, res, "pl2Admin", null);
        break;
      case "/api/admin/password": {
        const id = field("id");
        const password = String(randomInt(1000000)).padStart(6, "0");
        const salt = newSalt();
        const hash = (await digest(password, salt)).toString("hex");
        if (!session(req, "pl2Admin")) return fail("请登录后台", 401);
        const user = db.player(id);
        if (!user) return fail("用户不存在", 404);
        db.reset(id, salt, hash);
        attempts.delete("player:" + user.name);
        for (const [token, item] of sessions)
          if (item.id === id) revoke(token, "密码已重置，请重新登录");
        return reply({ password });
      }
      case "/api/admin/ban":
      case "/api/admin/delete": {
        const user = db.player(field("id"));
        if (!user) return fail("用户不存在", 404);
        const remove = path.endsWith("/delete");
        if (!remove && typeof data.banned !== "boolean")
          return fail("请指定禁玩状态");
        const status = data.banned ? "banned" : "active";
        db.change(user, remove ? "deleted" : status);
        if (remove || data.banned)
          for (const [token, item] of sessions)
            if (item.id === user.id)
              revoke(token, remove ? "该用户已删除" : "该用户已被禁玩");
        break;
      }
      case "/api/admin/model": {
        const url = field("url"),
          model = field("model"),
          key = field("key") || db.model().key;
        if (
          !URL.canParse(url) ||
          !/^https?:\/\//i.test(url) ||
          new URL(url).username ||
          new URL(url).password ||
          /[?#]/.test(url)
        )
          return fail("请填写不含凭据、查询参数的 HTTP 或 HTTPS 地址");
        if (!model || !key) return fail("请填写模型名和 API Key");
        db.saveModel(url, model, key);
        break;
      }
      case "/api/guest": {
        const existing = sessions.get(session(req));
        if (existing && !existing.guest) return fail("请先退出当前账号", 409);
        const id = existing?.id ?? randomUUID();
        if (!existing) login(req, res, "pl2Player", id, true);
        return reply({ id, name: "访客", guest: true });
      }
      case "/api/register":
      case "/api/login": {
        const { name, password } = data;
        const registering = path === "/api/register";
        if (
          typeof name !== "string" ||
          !name ||
          name.length > 12 ||
          (registering && !/^[A-Za-z]{1,12}$/.test(name))
        )
          return fail("用户名只能包含 1 至 12 个英文字母");
        if (
          typeof password !== "string" ||
          !password.trim() ||
          password.length > 64
        )
          return fail("密码应为 1 至 64 个字符，不能全为空格");
        const key = "player:" + name;
        if (!registering && limited(key)) return fail("请稍后再试", 429);
        const salt = registering
          ? newSalt()
          : db.byName(name)?.salt || newSalt();
        const hash = await digest(password, salt);
        const user = db.byName(name);
        if (registering) {
          if (user) return fail("该账号已存在", 409);
          const id = randomUUID();
          db.register(id, name, salt, hash.toString("hex"), Date.now());
          login(req, res, "pl2Player", id);
          return reply({ id, name });
        }
        if (
          !user?.hash ||
          user.salt !== salt ||
          !timingSafeEqual(hash, Buffer.from(user.hash, "hex"))
        )
          return fail("账号或密码错误", 401);
        attempts.delete(key);
        if (user.status !== "active") return fail("该用户已被禁玩", 403);
        login(req, res, "pl2Player", user.id);
        return reply({ id: user.id, name });
      }
      case "/api/leave":
        login(req, res, "pl2Player", null);
        break;
      default:
        return fail("无此接口", 404);
    }
    reply();
  }
  return {
    api,
    session,
    roomLimited: (token) => limited("room:" + sessions.get(token)?.id),
    isGuest: (token) => sessions.get(token)?.guest,
    identity: (token) => sessions.get(token)?.id,
  };
}
