import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";

test(
  "REQ-031 邀请注册、模型、重置、禁玩与匿名拦截",
  { timeout: 15000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "pocketlab-"));
    writeFileSync(
      join(dir, "data.json"),
      JSON.stringify({
        model: { url: "https://api.deepseek.com", model: "example", key: "" },
        users: ["pending", "active", "banned", "banned"].map((status, i) => ({
          status,
          code: "OLD" + i,
          id: "id" + i,
          name: "旧用户" + i,
          createdAt: 1,
          joinedAt: i === 1 || i === 3 ? 2 : undefined,
        })),
      }),
    );
    const proc = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, PORT: 0, POCKETLAB_DATA: dir },
    });
    proc.stderr.pipe(process.stderr);
    t.after(async () => {
      if (proc.kill()) await once(proc, "exit");
      rmSync(dir, { recursive: true, force: true });
    });
    let log = "";
    for await (const chunk of proc.stdout) {
      log += chunk;
      if (log.includes("http://")) break;
    }
    const origin = log.match(/http:\/\/127.0.0.1:\d+/)[0];
    const call = async (path, body, cookie = "", status = 200) => {
      const res = await fetch(origin + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      assert.equal(res.status, status, path);
      return {
        ...result,
        cookie: res.headers.get("set-cookie")?.split(";")[0],
      };
    };
    await call("admin/state", undefined, "", 401);
    const password = readFileSync(join(dir, "admin-password"), "utf8").trim();
    const admin = (await call("admin/login", { password })).cookie;
    const manage = (path, body) => call("admin/" + path, body, admin);
    const model = {
      url: "https://api.deepseek.com",
      model: "demo",
      key: "fake-private-key",
    };
    await manage("model", model);
    await manage("model", { ...model, model: "next", key: "" });
    assert.deepEqual((await manage("state")).model, {
      url: model.url,
      model: "next",
      hasKey: true,
    });
    await call("enter", { code: "OLD1" }, "", 404);
    await manage("state");
    const old = await manage("state");
    assert.deepEqual(
      old.users.map((u) => u.id),
      ["id1", "id3"],
    );
    const reset = await manage("password", { id: "id1" });
    assert.match(reset.password, /^\d{6}$/);
    assert.equal(
      (await call("login", { name: "旧用户1", password: reset.password })).id,
      "id1",
    );
    const invite = await manage("invite", {});
    assert.match(invite.code, /^\d{6}$/);
    assert.equal((await manage("state")).users.length, old.users.length);
    const info = { name: "Alice", password: " synthetic ", inviteCode: invite.code };
    for (const name of ["", "abc123", "a ", "超", "abcdefghijklmn"])
      await call("register", { ...info, name }, "", 400);
    await call("register", { ...info, password: "  " }, "", 400);
    const { id, cookie: a } = await call("register", info);
    await call("register", info, "", 400);
    const used = (await manage("state")).invites[0];
    assert.equal(used.id, invite.id);
    assert.equal(used.name, info.name);
    assert.ok(used.usedAt);
    assert.deepEqual(Object.keys(used).sort(), ["createdAt","id","name","revokedAt","usedAt"]);
    await call("admin/revoke-invite", { id: invite.id }, admin, 409);
    info.inviteCode = (await manage("invite", {})).code;
    await call("register", info, "", 409);
    const b = (await call("register", { ...info, name: "alice" })).cookie;
    await call("admin/state", undefined, a, 401);
    assert.deepEqual(Object.keys((await manage("state")).users[0]).sort(), [
      "createdAt",
      "id",
      "joinedAt",
      "name",
      "status",
    ]);
    assert.equal((await call("model-status", undefined, a)).configured, true);
    const connect = async (cookie) => {
      const socket = new WebSocket(origin.replace("http", "ws") + "/table", {
        origin,
        headers: { cookie },
      });
      await once(socket, "open");
      return socket;
    };
    await call("guest", {}, "", 404);
    await call("admin/invite", {}, a, 401);
    await call("admin/revoke-invite", {id:invite.id}, a, 401);
    const hand = { cmd: "start", seats: [1, 1, 1, 1, 1], demo: true, id: 1 };
    for (const token of ["", "pl2Player=old-guest", admin, admin.replace("pl2Admin", "pl2Player")]) {
      await call("training", hand, token, 401);
      await assert.rejects(connect(token), /401/);
    }
    const training = await call("training", hand, a);
    assert.deepEqual(training.p.map(p => p.cards.length), [2, 0, 0, 0, 0, 0]);
    assert.ok(!("deck" in training));
    await call("training", { cmd: "move", revision: training.revision, action: 80 }, b, 409);
    await call("admin/model", { ...model, key: "", url: "https://api.openai.com" }, admin, 400);
    const socket = await connect(a);
    const closed = once(socket, "close");
    const next = await manage("password", { id });
    await closed;
    await call("me", undefined, a, 401);
    await call("login", info, "", 401);
    info.password = next.password;
    const c = (await call("login", info)).cookie;
    const activeSocket = await connect(c);
    const disconnected = once(activeSocket, "close");
    await manage("ban", { id, banned: true });
    await disconnected;
    await call("training", hand, c, 401);
    await assert.rejects(connect(c), /401/);
    await call("me", undefined, c, 401);
    await call("me", undefined, b);
    await call("login", info, "", 403);
    await manage("ban", { id, banned: false });
    const last = (await call("login", info)).cookie;
    await manage("delete", { id });
    await call("me", undefined, last, 401);
    await call("register", { ...info, inviteCode: invite.code }, "", 400);
    await call("login", info, "", 401);
    for (let i = 0; i < 10; i++)
      await call("login", { ...info, name: "Missing" }, "", 401);
    await call("login", { ...info, name: "Missing" }, "", 429);
  },
);

import { DatabaseSync } from "node:sqlite";
import { openAccounts } from "./accounts.js";
import { readdirSync } from "node:fs";
test("v0.2 SQLite 迁移可重启、重名保留、配置加密和备份可恢复", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pocket-migrate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "accounts.sqlite");
  const legacy = new DatabaseSync(file);
  legacy.exec(`CREATE TABLE invites(code TEXT PRIMARY KEY);
 CREATE TABLE users(id TEXT,name TEXT,code TEXT,status TEXT,createdAt INTEGER,joinedAt INTEGER);
 INSERT INTO users VALUES('a','Sam','A','active',1,1),('b','Sam','B','banned',2,2);
 CREATE TABLE model_settings(id INTEGER PRIMARY KEY,url TEXT,model TEXT,key TEXT);
 INSERT INTO model_settings VALUES(1,'https://example.org','sample','fictional');`);
  legacy.close();
  for (let i = 0; i < 2; i++) {
    const db = openAccounts(dir);
    assert.equal(db.player("b").name, "Sam_2");
    assert.equal(db.player("b").status, "banned");
    assert.equal(db.player("a").hash, null);
    assert.equal(db.model().key, "fictional");
    db.close();
  }
  const migrated = new DatabaseSync(file);
  assert.notEqual(
    migrated.prepare("SELECT key FROM model_settings").get().key,
    "fictional",
  );
  migrated.close();
  const backups = readdirSync(dir).filter((f) => f.includes(".v02-"));
  assert.equal(backups.length, 1);
  const backup = new DatabaseSync(join(dir, backups[0]));
  assert.equal(backup.prepare("SELECT count(*) n FROM users").get().n, 2);
  backup.close();
});
