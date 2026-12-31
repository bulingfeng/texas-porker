import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as joinPath } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test, { type TestContext } from 'node:test'
import { act, join, view } from './game'
import { Store } from './store'

function temporaryFile(t: TestContext) {
  const dir = mkdtempSync(joinPath(tmpdir(), 'poker-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return joinPath(dir, 'data', 'poker.sqlite')
}

async function play(store: Store) {
  const first = await store.register('甲')
  const second = await store.register('乙')
  const a = await store.authenticate(first.token)
  const b = await store.authenticate(second.token)
  const { code } = await store.create(a)
  await store.update(code, room => join(room, b))
  const started = await store.update(code, room => act(room, a.id, room.version, 'start'))
  const raised = await store.update(code, room => act(room, a.id, started.version, 'raise'))
  assert.equal(raised.pot, 30)
  return { first, second, a, b, code, raised }
}

test('独立内存数据库互不共享，重复提交只生效一次', async t => {
  const store = new Store()
  const other = new Store()
  t.after(() => { store.close(); other.close() })
  const { first, b, code, raised } = await play(store)
  await assert.rejects(other.authenticate(first.token), /访客会话无效/)
  await assert.rejects(other.update(code), /房间不存在/)
  const fold = () => store.update(code, room => act(room, b.id, raised.version, 'fold'))
  const attempts = await Promise.allSettled([fold(), fold()])
  assert.deepEqual(attempts.map(a => a.status), ['fulfilled', 'rejected'])
  assert.deepEqual((await store.update(code)).players.map(p => p.chips), [1010, 990])
})

test('重启恢复访客、行动权、隐私和终局，结算重试仍然只有一笔结算及两条流水', async t => {
  const path = temporaryFile(t)
  let store = new Store(path)
  t.after(() => store.close())
  const { first, second, a, b, code, raised } = await play(store)
  store.close()
  store = new Store(path)
  assert.deepEqual(await store.authenticate(first.token), a)
  assert.deepEqual(await store.authenticate(second.token), b)
  const resumed = await store.update(code)
  assert.deepEqual(resumed, raised)
  assert.deepEqual(view(resumed, a.id).players[1].cards, [])
  assert.deepEqual(view(resumed, b.id).players[0].cards, [])
  assert.equal(view(resumed, b.id).turn, 1)
  const finished = await store.update(code, room => act(room, b.id, raised.version, 'fold'))
  store.close()
  store = new Store(path)
  assert.deepEqual(await store.update(code), finished)
  const db = new DatabaseSync(path)
  t.after(() => db.close())
  // Replay a pre-settlement snapshot to exercise the unique hand constraint,
  // even if the second action would produce a different payout.
  db.prepare('UPDATE rooms SET state=? WHERE code=?').run(JSON.stringify(raised), code)
  const replay = await store.update(code, room => {
    act(room, b.id, raised.version, 'fold')
    room.players[0].chips = 900
    room.players[1].chips = 1100
  })
  assert.deepEqual(replay, finished)
  assert.deepEqual(await store.update(code), finished)
  const results = db.prepare('SELECT final_state FROM settlements').all()
  assert.equal(results.length, 1)
  assert.deepEqual(JSON.parse(String(results[0].final_state)), finished)
  const entries = db.prepare('SELECT guest_id,balance,delta FROM chip_ledger ORDER BY balance DESC').all()
  assert.deepEqual(entries.map(e => ({ ...e })), [
    { guest_id: a.id, balance: 1010, delta: 10 }, { guest_id: b.id, balance: 990, delta: -10 },
  ])
})

test('第二条流水失败时回滚房间、结算和第一条流水，移除故障后可继续', async t => {
  const path = temporaryFile(t)
  const store = new Store(path)
  const db = new DatabaseSync(path)
  t.after(() => { db.close(); store.close() })
  const { b, code, raised } = await play(store)
  db.exec(`
    CREATE TRIGGER fail_second BEFORE INSERT ON chip_ledger
    WHEN EXISTS(SELECT 1 FROM chip_ledger WHERE hand_id = NEW.hand_id)
    BEGIN SELECT RAISE(ABORT, 'second entry failed'); END;
  `)
  const fold = () => store.update(code, room => act(room, b.id, raised.version, 'fold'))
  await assert.rejects(fold(), /second entry failed/)
  assert.deepEqual(await store.update(code), raised)
  assert.equal(db.prepare('SELECT count(*) AS n FROM settlements').get()?.n, 0)
  assert.equal(db.prepare('SELECT count(*) AS n FROM chip_ledger').get()?.n, 0)
  db.exec('DROP TRIGGER fail_second')
  assert.equal((await fold()).stage, 'finished')
  assert.equal(db.prepare('SELECT count(*) AS n FROM settlements').get()?.n, 1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM chip_ledger').get()?.n, 2)
})
