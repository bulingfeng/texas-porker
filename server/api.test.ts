import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { WebSocket } from 'ws'
import { createApp } from './app'
import { Store } from './store'
import type { view } from './game'

type State = ReturnType<typeof view>
function message(socket: WebSocket) {
  return once(socket, 'message').then(([data]) => JSON.parse(data.toString()) as { type: string; state: State })
}

test('双会话房间同步、断线恢复、弃牌隐私与结算重试', { timeout: 10000 }, async t => {
  const store = new Store()
  const app = await createApp(store)
  const sockets: WebSocket[] = []
  t.after(async () => {
    sockets.forEach(s => s.terminate())
    await app.close()
    store.close()
  })
  await app.listen(0, '127.0.0.1')
  const url = await app.getUrl()
  async function post(path: string, token = '', nickname?: string) {
    return fetch(url + '/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ nickname }),
    })
  }
  const [a, b, c] = await Promise.all(['甲', '乙', '丙'].map(async name =>
    (await (await post('guests', '', name)).json()).token))
  const { code } = await (await post('rooms', a)).json()
  const enter = 'rooms/' + code + '/join'
  async function connect(token: string): Promise<[WebSocket, State]> {
    const ws = new WebSocket(url.replace('http', 'ws') + '/ws')
    sockets.push(ws)
    await once(ws, 'open')
    ws.send(JSON.stringify({ type: 'auth', token, code }))
    return [ws, (await message(ws)).state]
  }
  const [host] = await connect(a)
  const joined = message(host)
  assert.equal((await post(enter, b)).status, 201)
  const initial = (await joined).state
  assert.equal((await post(enter, c)).status, 400)
  const [guest, second] = await connect(b)
  assert.deepEqual(initial.players, second.players)
  assert.deepEqual(initial.players.map(p => p.nickname), ['甲', '乙'])
  function send(ws: WebSocket, state: State, action: string) {
    ws.send(JSON.stringify({ type: 'action', action, version: state.version }))
  }
  send(host, initial, 'start')
  const [first, other] = await Promise.all([message(host), message(guest)])
  assert.equal(first.state.turn, 0)
  assert.equal(first.state.pot, 15)
  assert.deepEqual(first.state.players.map(p => p.chips), [995, 990])
  assert.deepEqual(first.state.players.map(p => p.cards.length), [2, 0])
  assert.deepEqual(other.state.players.map(p => p.cards.length), [0, 2])
  assert.ok(!('deck' in first.state))
  send(guest, other.state, 'raise')
  assert.equal((await message(guest)).type, 'error')
  send(host, initial, 'start')
  assert.equal((await message(host)).type, 'error')
  host.close()
  const [again, restored] = await connect(a)
  assert.deepEqual(restored, first.state)
  send(again, restored, 'raise')
  const [, raised] = await Promise.all([message(again), message(guest)])
  assert.equal(raised.state.players[0].bet, 20)
  send(guest, raised.state, 'fold')
  const [win, loss] = await Promise.all([message(again), message(guest)])
  assert.deepEqual(win.state.players.map(p => p.chips), [1010, 990])
  assert.deepEqual(win.state.players[1].cards, [])
  assert.deepEqual(loss.state.players[0].cards, [])
  assert.equal(win.state.result?.reason, 'fold')
  send(guest, raised.state, 'fold')
  assert.equal((await message(guest)).type, 'error')
  assert.deepEqual((await connect(b))[1], loss.state)
})
