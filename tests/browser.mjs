import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

const url = process.env.POKER_URL || 'http://localhost:8080'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
async function session(width=1440) {
  const p = await browser.newPage({ viewport: {width, height:900} })
  p.setDefaultTimeout(10000)
  p.on('pageerror', e => errors.push(e.message))
  return p
}
async function create(password='',bots=false) {
  const host=await session()
  await host.goto(url)
  await host.getByText('访客组局').click()
  await host.getByLabel('本桌昵称').fill('房主')
  if (bots) await host.getByText('中等 AI',{exact:true}).click()
  await host.getByLabel('房间密码').fill(password)
  await host.getByText('创建并邀请').click()
  const link=await host.getByLabel('邀请链接').inputValue()
  assert.match(new URL(link).search,/^\?room=[a-f0-9]{12}$/)
  if(password) assert.ok(!link.includes(password))
  return {host,link}
}
try {
  const {host, link} = await create()
  const guest = await session(390)
  await guest.goto(link)
  await guest.locator('.room-ui .primary').click()
  await host.getByText(/在线真人 · 2/).waitFor()
  await host.getByText('开始发牌').click()
  await host.locator('.actions .fold').click()
  await host.getByText('下一手',{exact:true}).waitFor()
  await guest.getByText('等待房主发牌',{exact:true}).waitFor()
  assert.equal(await host.locator('.actions b').innerText(),await guest.locator('.actions b').innerText())
  console.log('访客组局、邀请、手机宽度入桌、双人结算通过')

  const password=randomUUID()
  const locked=await create(password,true)
  const newcomers=await Promise.all([session(),session(390)])
  for(const p of newcomers){
    await p.goto(locked.link)
    await p.locator('.room-ui .primary').click()
    await p.getByText('请输入房间密码',{exact:true}).waitFor()
    await p.getByLabel('房间密码').fill('wrong')
    await p.locator('.room-ui .primary').click()
    await p.getByText(/房间密码错误/).waitFor()
    await p.getByLabel('房间密码').fill(password)
  }
  await locked.host.getByText('开始发牌').click()
  await locked.host.getByTitle('暂停').click()
  for(const p of newcomers) {
    const state = new Promise(resolve => p.once('websocket',ws=>ws.once('framereceived',f=>resolve(JSON.parse(f.payload)))))
    await p.locator('.room-ui .primary').click()
    await p.getByText('好友桌',{exact:true}).waitFor()
    const {game}=await state
    assert.equal(game.id,1)
    assert.equal(game.p[0].cards.length,2)
    assert.ok(game.p.slice(1).every(seat=>!seat.cards.length))
    assert.equal(game.deck,undefined)
  }
  assert.deepEqual(errors,[])
  console.log('每名新玩家独立验密、当手自动替换 AI 和私牌隔离通过')
} finally {
  await browser.close()
}
