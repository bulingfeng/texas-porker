import { DatabaseSync } from "node:sqlite";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, randomInt, randomUUID, createCipheriv, createDecipheriv, createHmac } from "node:crypto";

export function openAccounts(dir) {
  const file = join(dir, "accounts.sqlite");
  const db = new DatabaseSync(file);
  chmodSync(file, 0o600);
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON",
  );
  const version = db.prepare("PRAGMA user_version").get().user_version;
  if (version > 4) throw Error("账号库版本过高");
  const keyPath = join(dir, "model.key");
  if (!existsSync(keyPath) && version < 3)
    writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
  const master = readFileSync(keyPath);
  function seal(value) {
    if (!value) return "";
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", master, iv);
    const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
  }
  function unseal(value) {
    if (!value) return "";
    const buf = Buffer.from(value, "base64");
    const cipher = createDecipheriv("aes-256-gcm", master, buf.subarray(0, 12));
    cipher.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([
      cipher.update(buf.subarray(28)),
      cipher.final(),
    ]).toString("utf8");
  }
  function saveModel(url, model, key) {
    db.prepare("INSERT OR REPLACE INTO model_settings VALUES(1,?,?,?)").run(
      url,
      model,
      seal(key),
    );
  }
  if (version < 3) {
    const legacy = db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'",
      )
      .get();
    const json = join(dir, "data.json");
    const old =
      !legacy && existsSync(json) ? JSON.parse(readFileSync(json, "utf8")) : {};
    if (legacy) {
      const backup = file + ".v02-" + Date.now();
      db.prepare("VACUUM INTO ?").run(backup);
      chmodSync(backup, 0o600);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      const users = legacy
        ? db.prepare("SELECT * FROM users ORDER BY rowid").all()
        : (old.users || [])
            .filter((u) => old.invites || u.joinedAt || u.status === "active")
            .reverse();
      db.exec(`
        DROP TABLE IF EXISTS users;
        DROP TABLE IF EXISTS invites;
        CREATE TABLE users (
          id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, salt TEXT, hash TEXT,
          status TEXT NOT NULL CHECK(status IN ('active','banned')),
          createdAt INTEGER NOT NULL, joinedAt INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS model_settings (
          id INTEGER PRIMARY KEY CHECK(id=1), url TEXT NOT NULL, model TEXT NOT NULL, key TEXT NOT NULL
        ) STRICT;
        CREATE TABLE administrator (id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, hash TEXT NOT NULL) STRICT;
      `);
      const reserved = new Set(users.map((u) => u.name));
      const used = new Set();
      for (const u of users) {
        let name = u.name;
        for (let i = 2; used.has(name); i++) {
          const suffix = "_" + i;
          name = u.name.slice(0, 12 - suffix.length) + suffix;
          if (reserved.has(name)) used.add(name);
        }
        used.add(name);
        db.prepare("INSERT INTO users VALUES(?,?,NULL,NULL,?,?,?)").run(
          u.id,
          name,
          u.status,
          u.createdAt,
          u.joinedAt ?? u.createdAt,
        );
      }
      const m = db.prepare("SELECT * FROM model_settings").get() ?? old.model;
      saveModel(
        m?.url ?? "https://api.deepseek.com",
        m?.model ?? "deepseek-chat",
        m?.key ?? "",
      );
      db.exec("PRAGMA user_version=3; COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  }
  if (version < 4) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE registration_invites (
        id TEXT PRIMARY KEY, digest BLOB UNIQUE NOT NULL, createdAt INTEGER NOT NULL,
        usedAt INTEGER, name TEXT, revokedAt INTEGER,
        CHECK ((usedAt IS NULL) = (name IS NULL)),
        CHECK (usedAt IS NULL OR revokedAt IS NULL)
      ) STRICT;
      PRAGMA user_version=4;
      COMMIT;
    `);
  }

  // A keyed index keeps six-digit codes out of storage and preserves the
  // uniqueness constraint even when the player is later deleted.
  const inviteKey = createHmac("sha256", master)
    .update("PocketLab/registration-invites/v1").digest();
  const inviteDigest = code => createHmac("sha256", inviteKey).update(code).digest();
  function issueInvite() {
    const insert = db.prepare(`
      INSERT INTO registration_invites(id,digest,createdAt) VALUES(?,?,?)
      ON CONFLICT(digest) DO NOTHING
    `);
    for (let attempt = 0; attempt < 100; attempt++) {
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      const id = randomUUID();
      if (insert.run(id, inviteDigest(code), Date.now()).changes)
        return { id, code };
    }
    return null;
  }
  function register(id, name, salt, hash, now, code) {
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return "invalid";
    db.exec("BEGIN IMMEDIATE");
    try {
      const claimed = db.prepare(`
        UPDATE registration_invites SET usedAt=?, name=?
        WHERE digest=? AND usedAt IS NULL AND revokedAt IS NULL
      `).run(now, name, inviteDigest(code));
      if (!claimed.changes) {
        db.exec("ROLLBACK");
        return "invalid";
      }
      const created = db.prepare(`
        INSERT INTO users VALUES(?,?,?,?,'active',?,?) ON CONFLICT(name) DO NOTHING
      `).run(id, name, salt, hash, now, now);
      if (!created.changes) {
        db.exec("ROLLBACK");
        return "duplicate";
      }
      db.exec("COMMIT");
      return "created";
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    close: () => db.close(),
    admin: () => db.prepare("SELECT salt,hash FROM administrator").get(),
    setAdmin: (salt, hash) =>
      db.prepare("INSERT INTO administrator VALUES(1,?,?)").run(salt, hash),
    model: () => {
      const m = db.prepare("SELECT url,model,key FROM model_settings").get();
      return { ...m, key: unseal(m.key) };
    },
    saveModel,
    users: () =>
      db
        .prepare(
          "SELECT id,name,status,createdAt,joinedAt FROM users ORDER BY rowid DESC",
        )
        .all(),
    player: (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id),
    byName: (name) => db.prepare("SELECT * FROM users WHERE name=?").get(name),
    issueInvite,
    register,
    invites: () => db.prepare(`
      SELECT id,createdAt,usedAt,name,revokedAt FROM registration_invites ORDER BY rowid DESC
    `).all(),
    revokeInvite: id => db.prepare(`
      UPDATE registration_invites SET revokedAt=?
      WHERE id=? AND usedAt IS NULL AND revokedAt IS NULL
    `).run(Date.now(), id).changes === 1,
    reset: (id, salt, hash) =>
      db
        .prepare("UPDATE users SET salt=?,hash=? WHERE id=?")
        .run(salt, hash, id),
    change: (u, status) =>
      status === "deleted"
        ? db.prepare("DELETE FROM users WHERE id=?").run(u.id)
        : db.prepare("UPDATE users SET status=? WHERE id=?").run(status, u.id),
  };
}
