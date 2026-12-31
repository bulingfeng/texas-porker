import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";

test(
  "REQ-003 / REQ-005 旧码迁移、邀请注册、管理权限、邀请码、模型、禁玩与删除",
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
      assert.equal(res.status, status, path + " " + JSON.stringify(result));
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
    for (const code of ["", "wrong"]) await call("enter", { code }, "", 403);
    const old = await manage("state");
    assert.deepEqual(
      old.users.map((u) => u.id),
      ["id1", "id3"],
    );
    assert.deepEqual(
      old.invites.map((i) => i.status),
      ["pending", "used", "disabled", "used"],
    );
    assert.equal((await call("enter", { code: "OLD1" })).id, "id1");
    for (const code of ["OLD2", "OLD3", "wrong", ""])
      await call("enter", { code, name: "绕过" }, "", 403);
    const { code } = await manage("invite", {});
    assert.equal((await call("enter", { code })).needsRegistration, true);
    await call("enter", { code, name: "  " }, "", 400);
    const pending = await manage("state");
    assert.deepEqual(pending.users, old.users);
    assert.equal(pending.invites[0].status, "pending");
    assert.equal(pending.invites[0].name, "");
    const { id, cookie: a } = await call("enter", { code, name: "测试用户" });
    await call("enter", { code, name: "重复注册" }, "", 409);
    assert.equal((await call("enter", { code })).id, id);
    const registered = await manage("state");
    assert.equal(registered.users.length, 3);
    assert.equal(registered.invites[0].status, "used");
    assert.equal(registered.invites[0].name, "测试用户");
    await call("admin/state", undefined, a, 401);
    const b = (await call("enter", { code: "OLD0", name: "旧邀请" })).cookie;
    const socket = new WebSocket(origin.replace("http", "ws") + "/table", {
      origin,
      headers: { cookie: a },
    });
    await once(socket, "open");
    const closed = once(socket, "close");
    await manage("ban", { id, banned: true });
    await closed;
    await call("me", undefined, a, 401);
    await call("me", undefined, b);
    await call("enter", { code }, "", 403);
    await call("enter", { code, name: "绕过禁玩" }, "", 403);
    await manage("ban", { id, banned: false });
    const c = (await call("enter", { code })).cookie;
    await manage("delete", { id });
    await call("me", undefined, c, 401);
    await call("enter", { code }, "", 403);
    await call("enter", { code, name: "绕过删除" }, "", 403);
    const final = await manage("state");
    assert.equal(final.users.length, 3);
    assert.equal(final.invites[0].status, "disabled");
  },
);
