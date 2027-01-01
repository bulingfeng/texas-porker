import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { openAccounts } from "./accounts.js";

test("REQ-031 六位前导零、历史冲突重抽、摘要存储、建号失败回滚", t => {
  const dir = mkdtempSync(join(tmpdir(), "pocket-invites-"));
  const store = openAccounts(dir);
  const sql = new DatabaseSync(join(dir, "accounts.sqlite"));
  t.after(() => {
    sql.close();
    store.close();
    rmSync(dir, {recursive:true, force:true});
  });
  // Force repeated random draws after each state transition.
  const draws = [1, 1, 2, 1, 2, 3];
  const mocked = t.mock.method(crypto, "randomInt", () => draws.shift());
  syncBuiltinESMExports();
  try {
    const first = store.issueInvite();
    assert.equal(first.code, "000001");
    assert.ok(store.revokeInvite(first.id));
    const second = store.issueInvite();
    assert.equal(second.code, "000002");
    sql.exec(`CREATE TRIGGER abort_registration BEFORE INSERT ON users
      BEGIN SELECT RAISE(ABORT, 'failed registration'); END`);
    const register = () => store.register("user", "Alice", "salt", "hash", Date.now(), second.code);
    assert.throws(register, /failed registration/);
    assert.equal(store.invites()[0].usedAt, null);
    assert.equal(store.users().length, 0);
    sql.exec("DROP TRIGGER abort_registration");
    assert.equal(register(), "created");
    store.change(store.player("user"), "deleted");
    assert.equal(register(), "invalid");
    assert.equal(store.issueInvite().code, "000003");
    const rows = sql.prepare("SELECT * FROM registration_invites").all();
    for (const row of rows) {
      assert.equal(row.digest.length, 32);
      assert.ok(!("code" in row));
    }
  } finally {
    mocked.mock.restore();
    syncBuiltinESMExports();
  }
});

test("REQ-031 重启、撤销、并发核销、统一失败提示及限速", {timeout:15000}, async t => {
  const dir = mkdtempSync(join(tmpdir(), "pocket-restart-"));
  let server, origin;
  async function start() {
    server = spawn(process.execPath, ["server.js"], {
      cwd: import.meta.dirname,
      env: { ...process.env, PORT:"0", ROOM_HOST:"127.0.0.1", POCKETLAB_DATA:dir, ROOM_PUBLIC_URL:"" },
      stdio:["ignore","pipe","inherit"],
    });
    const [message] = await once(server.stdout, "data", {signal:AbortSignal.timeout(5000)});
    origin = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  }
  async function stop() {
    if (server?.kill()) await once(server, "exit");
  }
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive:true, force:true });
  });
  async function call(path, body, cookie = "") {
    const res = await fetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET", body: JSON.stringify(body),
      headers: {cookie, "Content-Type":"application/json"},
    });
    return {status:res.status, cookie:res.headers.get("set-cookie")?.split(";")[0], ...await res.json()};
  }
  await start();
  const password = readFileSync(join(dir,"admin-password"),"utf8").trim();
  let admin = (await call("admin/login", {password})).cookie;
  const issue = () => call("admin/invite", {}, admin);
  const state = () => call("admin/state", undefined, admin);
  const retired = await issue();
  const invitation = await issue();
  assert.equal((await call("admin/revoke-invite", {id:retired.id}, admin)).status, 200);
  await stop();
  await start();
  assert.equal((await state()).status, 401);
  admin = (await call("admin/login", {password})).cookie;
  const before = await state();
  assert.equal(before.users.length, 0);
  assert.equal(before.invites.length, 2);
  assert.ok(before.invites.find(x => x.id === retired.id).revokedAt);
  const register = (name, inviteCode) => call("register", {name, password:"fixture", inviteCode});
  const contenders = await Promise.all(["Alice","Bob"].map(name => register(name, invitation.code)));
  assert.deepEqual(contenders.map(x=>x.status).sort(), [200,400]);
  const winner = contenders.find(x=>x.status===200);
  const after = await state();
  assert.equal(after.users.length, 1);
  assert.equal(after.invites.find(x=>x.id===invitation.id).name, winner.name);
  const missing = invitation.code === "000000" ? "111111" : "000000";
  for (const code of [undefined, "", "123", "1234567", 123456, "ABCDEF", retired.code, missing, invitation.code]) {
    const rejected = await register("Carol", code);
    assert.equal(rejected.status, 400);
    assert.equal(rejected.error, "邀请码无效或已使用");
    assert.ok(!rejected.cookie);
  }
  assert.equal((await register("Dave", invitation.code)).status, 429);
  await stop();
  await start();
  assert.equal((await call("login", {name:winner.name, password:"fixture"})).status, 200);
  assert.equal((await register("Carol", invitation.code)).status, 400);
});
