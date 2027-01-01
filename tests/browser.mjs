import {watchDealer, checkDeal} from './dealer.mjs'
import {issuer} from './invites.mjs'
import {checkTableScreen} from './fullscreen.mjs'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

// Only use a fresh local instance, even when a deployment URL is in the environment.
const dir = await mkdtemp(join(tmpdir(), 'pocketlab-room-'))
const server = spawn(process.execPath, ['server.js'], {
  cwd: 'frontend',
  env: { ...process.env, PORT: '0', POCKETLAB_DATA: dir, ROOM_HOST: '127.0.0.1',
    ROOM_PUBLIC_URL: '', ROOM_ALLOWED_HOSTS: '' },
  stdio: ['ignore', 'pipe', 'inherit']
})
const errors = []
let browser, url, issue
async function session(width) {
  const page = await browser.newPage({ viewport: { width, height: 844 } })
  page.setDefaultTimeout(8000)
  page.on('pageerror', e => errors.push(e.message))
  const frames = []
  page.on('websocket', socket => {
    if (new URL(socket.url()).pathname !== '/table') return
    socket.on('framereceived', ({ payload }) => frames.push(JSON.parse(payload.toString())))
  })
  return { page, frames, latest: () => frames.at(-1) }
}

async function play(password) {
  const host = await session(1440)
  const guest = await session(390)
  const a = host.page, b = guest.page
  await a.goto(url)
  await a.getByText('立即注册').click()
  await a.getByPlaceholder('例如 Alice').fill(password ? 'Alice' : 'Betty')
  await a.getByPlaceholder('设置登录密码').fill(randomUUID())
  await a.getByLabel('注册邀请码').fill(await issue())
  await a.getByText('注册并登录').click()
  await a.getByRole('button', { name: /真人玩/ }).click()
  const bigBlind = password ? 200 : 20
  const smallBlind = bigBlind/2
  const label = smallBlind + ' / ' + bigBlind
  await a.getByLabel('本桌昵称').fill('房主')
  assert.equal(await a.locator('.blind-picker [aria-pressed=true]').textContent(),'10 / 20')
  await a.locator('.blind-picker').getByText(label,{exact:true}).click()
  assert.equal(await a.locator('.waiting-table button.seat').count(), 5)
  assert.equal(await a.locator('.dialog [aria-label="关闭"]').count(), 0)
  if (password) {
    await a.getByText('设置密码', {exact: true}).click()
    await a.getByLabel('房间密码').fill(password)
  }
  await a.locator('.room-ui .primary').click()
  await a.getByText('等待好友加入').waitFor()
  assert.equal(await a.getByLabel('邀请链接').count(), 0)
  assert.equal(host.latest().game, null)
  assert.equal(host.latest().level, null)
  await a.getByTitle('邀请好友').click()
  const link = await a.getByLabel('邀请链接').inputValue()
  assert.equal(link, url + '/?room=' + host.latest().code)
  await a.getByLabel('关闭', {exact:true}).click()
  await b.goto(link)
  await b.getByText('登录组局').waitFor()
  assert.equal(guest.frames.length,0)
  const account = password ? 'David' : 'Carol'
  const secret = randomUUID()
  await b.getByText('立即注册').click()
  await b.getByPlaceholder('例如 Alice').fill(account)
  await b.getByPlaceholder('设置登录密码').fill(secret)
  await b.getByLabel('注册邀请码').fill(await issue())
  await b.getByText('注册并登录').click()
  await b.getByLabel('本桌昵称').waitFor()
  if (password) {
    await b.context().clearCookies()
    await b.goto(link)
    await b.getByPlaceholder('输入账号').fill(account)
    await b.getByPlaceholder('输入登录密码').fill(secret)
    await b.getByRole('button',{name:'登录',exact:true}).click()
  }
  assert.equal(await b.getByLabel('房间码或邀请链接').inputValue(),host.latest().code)
  await b.getByLabel('本桌昵称').fill('来宾')
  assert.equal(await b.locator('.room-tabs .selected').innerText(), '加入房间')
  const joinRoom = b.locator('.room-ui .primary')
  if (password) {
    await joinRoom.click()
    await b.getByRole('alert').filter({hasText:/请输入房间密码/}).waitFor()
    await b.getByLabel('房间密码').fill('wrong')
    await joinRoom.click()
    await b.getByRole('alert').filter({hasText:/房间密码错误/}).waitFor()
    assert.equal(host.latest().members.length, 1)
    assert.equal(guest.frames.length, 2)
    assert.ok(guest.frames.every(frame => frame.error && !frame.game && !frame.members))
    await b.getByLabel('房间密码').fill(password)
  }
  await joinRoom.click()
  await b.getByText('等待房主发牌').waitFor()
  assert.equal(await b.locator('.waiting-blinds').textContent(),'盲注 '+label)
  assert.equal(await b.locator('.blind-picker').count(),0)
  await Promise.all([watchDealer(a), watchDealer(b)])
  await a.getByText('开始发牌').click()
  await a.locator('.actions .fold').waitFor()
  await Promise.all([checkDeal(a,4,2), checkDeal(b,4,2)])
  await checkTableScreen(a)
  assert.equal(await a.getByLabel('自定义下注金额').inputValue(),String(2*bigBlind))
  await b.locator('.actions').waitFor()
  for (const player of [host,guest]) {
    const {game, members} = player.latest()
    assert.deepEqual(members.map(m => m.name), ['房主','来宾'])
    assert.deepEqual(game.p.map(p => p.cards.length), [2,0,0,0,0,0])
    assert.equal(game.deck, undefined)
    assert.equal(game.bigBlind,bigBlind)
    assert.equal(await player.page.locator('.pot b').textContent(),String(3*smallBlind))
    assert.deepEqual((await player.page.locator('.position-tags span').allTextContents()).sort(),
      ['D 庄家','小盲 '+smallBlind,'大盲 '+bigBlind].sort())
    if (password) assert.ok(!JSON.stringify(player.frames).includes(password))
  }
  await b.emulateMedia({reducedMotion:'reduce'})
  await a.locator('.actions .fold').click()
  await a.getByText('下一手', {exact:true}).waitFor()
  await b.getByText('等待房主发牌', {exact:true}).waitFor()
  assert.equal(host.latest().game.result, guest.latest().game.result)
  assert.equal(host.latest().sessionNet, -smallBlind)
  assert.equal(guest.latest().sessionNet, smallBlind)
  await b.getByTitle('查看我的积分').click()
  await b.getByText('确认购买 1,000').click()
  await b.getByText('完成', {exact:true}).click()
  assert.equal(guest.latest().sessionNet, smallBlind)
  assert.equal(guest.latest().purchaseSeq, 1)
  await a.getByText('下一手', {exact:true}).click()
  await b.locator('.actions .fold').waitFor()
  await checkDeal(a,8,2)
  await checkDeal(b,4,2)
  assert.equal(guest.latest().game.p[0].startingMoney, 3000+smallBlind)
  assert.equal(guest.latest().game.p[0].money, 3000)
  await b.locator('.actions .fold').click()
  await a.getByText('下一手', {exact:true}).waitFor()
  await b.getByText('等待房主发牌', {exact:true}).waitFor()
  assert.equal(guest.latest().sessionNet, 0)
  assert.equal(host.latest().sessionNet, 0)
  console.log(password ? '密码房空密码、错密、重试与双人连续结算通过' : '开放房邀请、手机入座、私牌隔离、补分与连续结算通过')
  await Promise.all([a.context().close(), b.context().close()])
}

try {
  const [line] = await once(server.stdout, 'data', {signal: AbortSignal.timeout(10000)})
  url = line.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  issue = await issuer(url,dir)
  browser = await chromium.launch({ channel: 'chrome' })
  await play('')
  await play(randomUUID().slice(0, 24))
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  if (server.kill()) await once(server, 'exit')
  await rm(dir, { recursive: true, force: true })
}
