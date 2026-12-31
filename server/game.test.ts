import assert from 'node:assert/strict'
import test from 'node:test'
import { act, createRoom, join, view, type Room } from './game'

const a = { id: 'a', nickname: 'A' }
const b = { id: 'b', nickname: 'B' }
function deal() {
  const room = createRoom('123456', a)
  assert.throws(() => act(room, a.id, room.version, 'start'))
  join(room, b)
  assert.throws(() => act(room, b.id, room.version, 'start'))
  act(room, a.id, room.version, 'start')
  return room
}
function move(room: Room, action: string) {
  act(room, room.players[room.turn!].id, room.version, action)
  assert.equal(room.pot + room.players[0].chips + room.players[1].chips, 2000)
}

test('拒绝越权、错误顺序、欠注过牌和重复操作', () => {
  const r = deal()
  assert.equal(new Set([...r.deck, ...r.players.flatMap(p => p.cards)]).size, 52)
  assert.throws(() => view(r, 'outsider'))
  assert.throws(() => act(r, b.id, r.version, 'raise'))
  assert.throws(() => move(r, 'check'))
  assert.throws(() => move(r, 'bet'))
  const version = r.version
  move(r, 'call')
  assert.throws(() => act(r, a.id, version, 'call'))
  assert.equal(r.turn, 1)
  assert.equal(r.pot, 20)
})

test('大盲算首注，每轮最多三次加注，转河加注额为20', () => {
  const r = deal()
  for (const step of [10, 10, 20, 20]) {
    if (r.stage !== 'preflop') move(r, 'bet')
    for (let n = 2; n <= 4; n++) {
      assert.equal(view(r, r.players[r.turn!].id).raiseTo, n * step)
      move(r, 'raise')
    }
    assert.throws(() => move(r, 'raise'))
    move(r, 'call')
  }
  assert.equal(r.result?.pot, 480)
})

for (const tie of [false, true]) {
  test(tie ? '公共同花顺平分' : '七选五葫芦胜两对', () => {
    const r = deal()
    r.players[0].cards = ['Ac', 'Ad']
    r.players[1].cards = ['Kc', 'Kd']
    r.deck = [...(tie ? ['Ts', 'Js', 'Qs', 'Ks', 'As'] : ['Ah', '2d', '2s', '7s', '9s']), '3s', '4s', '5s']
    move(r, 'call')
    move(r, 'check')
    for (const n of [3, 4, 5]) {
      assert.equal(r.board.length, n)
      assert.equal(r.turn, 1)
      assert.equal(r.pot, 20)
      move(r, 'check')
      move(r, 'check')
    }
    assert.equal(r.stage, 'finished')
    assert.deepEqual(r.result?.winners, tie ? [0, 1] : [0])
    assert.deepEqual(r.result?.hands, tie ? ['同花顺', '同花顺'] : ['葫芦', '两对'])
    assert.deepEqual(r.players.map(p => p.chips), tie ? [1000, 1000] : [1010, 990])
    assert.deepEqual(view(r, a.id).players[1].cards, ['Kc', 'Kd'])
  })
}
