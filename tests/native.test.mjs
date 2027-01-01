import {issuer} from './invites.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'

async function launch(t, lan = '') {
  const dir = await mkdtemp(join(tmpdir(), 'PocketLab native '))
  let child
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit')
      child.kill()
      await exit
    }
  }
  t.after(async () => {
    await stop()
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  async function start() {
    child = spawn(process.execPath, ['--import', 'tsx', 'native.mjs'], {
      env: { ...process.env, NATIVE_DATA: dir, PORT: '0', LAN_IP: lan },
      stdio: ['ignore', 'pipe', 'inherit']
    })
    let log = ''
    for await (const chunk of child.stdout.iterator({destroyOnReturn: false})) {
      log += chunk
      const url = log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (url && (!lan || log.includes('PocketLab LAN'))) return url
    }
    throw Error('Native server did not start')
  }
  return { dir, start, stop }
}

async function post(base, path, data) {
  const res = await fetch(base + '/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify(data)
  })
  assert.equal(res.status, 200, path)
  return res.headers.get('set-cookie').split(';')[0]
}

async function socket(base, cookie, path = '/table') {
  const ws = new WebSocket(base.replace('http:', 'ws:') + path, { origin: base, headers: {cookie} })
  await once(ws, 'open')
  return ws
}

async function exchange(ws, command) {
  const frame = once(ws, 'message')
  ws.send(JSON.stringify(command))
  return JSON.parse((await frame)[0])
}

test('native build serves both apps, health and authenticated WebSockets, preserving accounts after restart', {timeout: 30000}, async t => {
  const app = await launch(t)
  const url = await app.start()
  for (const path of ['/', '/admin/', '/admin/admin.js', '/assets/tokens.css'])
    assert.equal((await fetch(url + path)).status, 200)
  assert.deepEqual(await (await fetch(url + '/api/health')).json(), {ok:true})
  await assert.rejects(socket(url, '', '/ws'), /403/)
  for (const path of ['guests','rooms','guest','training'])
    assert.ok([401,403,404].includes((await fetch(url + '/api/' + path, {
      method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
    })).status), path)
  const password = (await readFile(join(app.dir, 'accounts', 'admin-password'), 'utf8')).trim()
  const issue = await issuer(url,join(app.dir,'accounts'))
  const account = {name:'Alice', password:randomUUID()}
  const cookie = await post(url, 'register', {...account,inviteCode:await issue()})
  const host = await socket(url, cookie)
  const room = await exchange(host, {cmd:'create'})
  assert.equal(room.link, url + '/?room=' + room.code)
  host.close()
  const inviteCode = await issue()
  await app.stop()
  const next = await app.start()
  await post(next, 'login', account)
  await post(next, 'register', {name:'Bob',password:randomUUID(),inviteCode})
  await post(next, 'admin/login', {password})
})

// Only publish the temporary player listener when explicitly requested.
const lan = process.env.TEST_LAN_IP
test('LAN shares the table while excluding admin and legacy routes', {skip: !lan, timeout: 20000}, async t => {
  const app = await launch(t, lan)
  const local = await app.start()
  const remote = local.replace('127.0.0.1', lan)
  const issue = await issuer(local,join(app.dir,'accounts'))
  const host = await socket(local, await post(local, 'register', {name:'Alice', password:randomUUID(), inviteCode:await issue()}))
  const room = await exchange(host, {cmd:'create'})
  assert.equal(room.link, remote + '/?room=' + room.code)
  assert.equal((await fetch(room.link)).status, 200)
  for (const path of ['/admin/', '/api/admin/state', '/api/health', '/ws'])
    assert.equal((await fetch(remote + path)).status, 403, path)
  await assert.rejects(socket(remote, '', '/ws'), /403/)
  const guest = await socket(remote, await post(remote, 'register', {name:'Bob', password:randomUUID(), inviteCode:await issue()}))
  const update = once(host, 'message')
  assert.equal((await exchange(guest, {cmd:'join', code:room.code})).members.length, 2)
  assert.equal(JSON.parse((await update)[0]).members.length, 2)
  guest.close()
  host.close()
})
