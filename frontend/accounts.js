import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Single local instance. Keep registration and retirement of a code atomic.
export function openAccounts(dir) {
  const db = new DatabaseSync(join(dir, "accounts.sqlite"));
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS invites (
      code TEXT PRIMARY KEY, createdAt INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','used','disabled'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL REFERENCES invites(code),
      status TEXT NOT NULL CHECK(status IN ('active','banned')),
      createdAt INTEGER NOT NULL, joinedAt INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS model_settings (
      id INTEGER PRIMARY KEY CHECK(id=1), url TEXT NOT NULL,
      model TEXT NOT NULL, key TEXT NOT NULL
    ) STRICT;
  `);
  function transaction(run) {
    db.exec("BEGIN IMMEDIATE");
    try {
      run();
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const addInvite = db.prepare("INSERT INTO invites VALUES (?,?,?)");
  const addUser = db.prepare("INSERT INTO users VALUES (?,?,?,?,?,?)");
  const setModel = db.prepare("INSERT OR REPLACE INTO model_settings VALUES (1,?,?,?)");
  // Optional one-time import only from the explicitly selected data directory.
  if (!db.prepare("SELECT id FROM model_settings").get()) {
    const file = join(dir, "data.json");
    const old = existsSync(file) ? JSON.parse(readFileSync(file,"utf8")) : {};
    const rows = old.users || [];
    const users = old.invites ? rows : rows.filter(u => u.joinedAt || u.status === "active");
    const invites = old.invites || rows.map(u => ({
      ...u, status: users.includes(u) ? "used" : u.status === "pending" ? "pending" : "disabled"
    }));
    transaction(() => {
      for (const i of invites.slice().reverse()) addInvite.run(i.code,i.createdAt,i.status);
      for (const u of users.slice().reverse()) addUser.run(u.id,u.name,u.code,u.status,u.createdAt,u.joinedAt ?? u.createdAt);
      setModel.run(old.model?.url ?? "https://api.deepseek.com",old.model?.model ?? "deepseek-chat",old.model?.key ?? "");
    });
  }
  return {
    model: () => db.prepare("SELECT url,model,key FROM model_settings").get(),
    saveModel: (url, model, key) => setModel.run(url, model, key),
    users: () => db.prepare("SELECT id,name,status,createdAt,joinedAt FROM users ORDER BY rowid DESC").all(),
    invites: () => db.prepare(`SELECT i.*, coalesce(u.name,'') AS name
      FROM invites i LEFT JOIN users u ON i.code=u.code ORDER BY i.rowid DESC`).all(),
    invite: code => db.prepare("SELECT * FROM invites WHERE code=?").get(code),
    issue: code => addInvite.run(code, Date.now(), "pending"),
    player: id => db.prepare("SELECT * FROM users WHERE id=?").get(id),
    byCode: code => db.prepare("SELECT * FROM users WHERE code=?").get(code),
    register: u => transaction(() => {
      addUser.run(u.id,u.name,u.code,u.status,u.createdAt,u.joinedAt);
      db.prepare("UPDATE invites SET status='used' WHERE code=? AND status='pending'").run(u.code);
    }),
    change: (u, status) => transaction(() => {
      if (status === "deleted") {
        db.prepare("DELETE FROM users WHERE id=?").run(u.id);
        db.prepare("UPDATE invites SET status='disabled' WHERE code=?").run(u.code);
      } else db.prepare("UPDATE users SET status=? WHERE id=?").run(status,u.id);
    }),
  };
}
