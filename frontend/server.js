import { createServer } from "node:http";
import { accessControl } from "./access-control.js";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { createRooms } from "./rooms.js";
const port = Number(process.env.PORT || 5181);
let connect, allowed;
const { api, session, identity, isGuest, roomLimited } = accessControl((token) => {
  for (const socket of ws.clients)
    if (socket.token === token) socket.terminate();
});

const http = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  if (
    !allowed.includes(req.headers.host) ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return res.writeHead(403).end();
  if (path.startsWith("/api/"))
    return api(req, res, path).catch(() => {
      res
        .writeHead(500, { "Content-Type": "application/json" })
        .end(JSON.stringify({ error: "无法处理请求，请检查本地存储" }));
    });
  if (path === "/admin")
    return res.writeHead(302, { location: "/admin/" }).end();
  const admin = /^\/admin\/(index\.html|admin\.(js|css))?$/.test(path);
  if (
    !admin &&
    !/^\/(dealer\.png|design-tokens\.html|assets\/[\w.-]+\.(js|css))?$/.test(
      path,
    )
  )
    return res.writeHead(404).end();
  const file = admin
    ? "../admin-web/" + (path.slice(7) || "index.html")
    : "./dist" + (path === "/" ? "/index.html" : path);
  try {
    const data = await readFile(new URL(file, import.meta.url));
    res
      .writeHead(200, {
        "content-type": {
          html: "text/html; charset=utf-8",
          js: "text/javascript",
          css: "text/css",
          png: "image/png",
        }[file.split(".").at(-1)],
        "cache-control": "no-store",
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const ws = new WebSocketServer({
  server: http,
  maxPayload: 450000,
  path: "/table",
  verifyClient: ({ origin, req }) =>
    allowed.includes(req.headers.host) &&
    origin === "http://" + req.headers.host &&
    !!session(req),
});
ws.on("connection", (socket, req) => {
  socket.token = session(req);
  const send = (message) => {
    if (socket.readyState !== 1) return;
    if (message.link && !process.env.ROOM_PUBLIC_URL)
      message.link = req.headers.origin + message.link;
    socket.send(JSON.stringify(message));
  };
  const c = connect(send, identity(socket.token));
  socket.alive = true;
  socket.on("pong", () => (socket.alive = true));
  socket.on("message", (data) => {
    try {
      if (!session(req)) return socket.terminate();
      const msg = JSON.parse(data);
      if (msg?.cmd === "create" && isGuest(socket.token))
        return send({ error: "请先登录再创建房间" });
      if ((msg?.cmd === "join" || msg?.cmd === "create") && roomLimited(socket.token))
        return send({ error: "进房过于频繁，请稍后重试" });
      if (msg?.cmd === "create") delete msg.level;
      c.receive(msg);
    } catch (e) {
      send({ error: e.message });
    }
  });
  socket.on("close", c.leave);
  socket.on("error", () => socket.terminate());
});
setInterval(() => {
  for (const s of ws.clients) {
    if (!s.alive) s.terminate();
    else {
      s.alive = false;
      s.ping();
    }
  }
}, 15000).unref();
http.listen(port, process.env.ROOM_HOST || "127.0.0.1", () => {
  const actual = http.address().port;
  const base = "http://127.0.0.1:" + actual;
  const publicURL = process.env.ROOM_PUBLIC_URL
    ? new URL(process.env.ROOM_PUBLIC_URL)
    : null;
  allowed = [
    "127.0.0.1:" + actual,
    "localhost:" + actual,
    "localhost:5173",
    "127.0.0.1:5173",
    "localhost:8080",
    "127.0.0.1:8080",
    publicURL?.host,
    ...(process.env.ROOM_ALLOWED_HOSTS || "").split(",").map((h) => h.trim()),
  ].filter(Boolean);
  connect = createRooms(publicURL?.origin || "");
  console.log("PocketLab", base, base + "/admin/");
});
