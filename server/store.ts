import { randomBytes, randomInt, randomUUID, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createRoom, RuleError, type Guest, type Room } from './game'

const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export function openDatabase(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      CREATE TABLE IF NOT EXISTS guests (
        id TEXT PRIMARY KEY, nickname TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY, state TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS settlements (
        hand_id TEXT PRIMARY KEY, room_code TEXT NOT NULL, final_state TEXT NOT NULL,
        settled_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) STRICT;
      CREATE TABLE IF NOT EXISTS chip_ledger (
        hand_id TEXT REFERENCES settlements(hand_id), guest_id TEXT REFERENCES guests(id),
        delta INTEGER NOT NULL, balance INTEGER NOT NULL CHECK(balance = 1000 + delta),
        PRIMARY KEY (hand_id, guest_id)
      ) STRICT;
    `)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export class Store {
  private readonly db: DatabaseSync

  constructor(path = ':memory:') {
    this.db = openDatabase(path)
  }

  close() {
    this.db.close()
  }

  async register(name: unknown) {
    if (typeof name !== 'string' || !name.trim() || [...name.trim()].length > 16)
      throw new RuleError('昵称长度应为 1 至 16 个字符')
    const token = randomBytes(32).toString('hex')
    const nickname = name.trim()
    this.db.prepare('INSERT INTO guests(id,nickname,token_hash) VALUES (?,?,?)')
      .run(randomUUID(), nickname, digest(token))
    return { token, nickname }
  }

  async authenticate(token: unknown): Promise<Guest> {
    if (typeof token === 'string' && token) {
      const guest = this.db.prepare('SELECT id,nickname FROM guests WHERE token_hash=?').get(digest(token))
      if (guest) return { id: String(guest.id), nickname: String(guest.nickname) }
    }
    throw new RuleError('访客会话无效，请重新登录')
  }

  async create(guest: Guest) {
    const insert = this.db.prepare('INSERT INTO rooms(code,state) VALUES (?,?) ON CONFLICT(code) DO NOTHING')
    for (let i = 0; i < 50; i++) {
      const code = String(randomInt(100000, 1000000))
      const room = createRoom(code, guest)
      if (insert.run(code, JSON.stringify(room)).changes) return room
    }
    throw new RuleError('房间繁忙，请稍后重试')
  }

  private read(code: string): Room {
    const row = this.db.prepare('SELECT state FROM rooms WHERE code=?').get(code)
    if (!row) throw new RuleError('房间不存在')
    return JSON.parse(String(row.state))
  }

  async update(code: string, change?: (room: Room) => void): Promise<Room> {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new RuleError('请填写六位房间码')
    if (!change) return this.read(code)
    // Hold the write lock from version validation through the last ledger entry.
    // All work inside this transaction must remain synchronous.
    this.db.exec('BEGIN IMMEDIATE')
    try {
      let room = this.read(code)
      const version = room.version
      change(room)
      if (version !== room.version) {
        if (room.result) room = this.recordSettlement(room)
        this.db.prepare('UPDATE rooms SET state=? WHERE code=?').run(JSON.stringify(room), code)
      }
      this.db.exec('COMMIT')
      return room
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  private recordSettlement(room: Room): Room {
    if (room.players.length !== 2 || room.players.reduce((n, p) => n + p.chips, 0) !== 2000)
      throw new Error('无效结算')
    const inserted = this.db.prepare(
      'INSERT INTO settlements(hand_id,room_code,final_state) VALUES (?,?,?) ON CONFLICT(hand_id) DO NOTHING'
    ).run(room.id, room.code, JSON.stringify(room))
    if (!inserted.changes) {
      const row = this.db.prepare('SELECT final_state FROM settlements WHERE hand_id=?').get(room.id)!
      return JSON.parse(String(row.final_state))
    }
    const entry = this.db.prepare('INSERT INTO chip_ledger(hand_id,guest_id,delta,balance) VALUES (?,?,?,?)')
    for (const p of room.players) entry.run(room.id, p.id, p.chips - 1000, p.chips)
    return room
  }
}
