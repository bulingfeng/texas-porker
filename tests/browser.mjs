import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.POKER_URL || 'http://localhost:8080'
const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
async function session() {
  const p = await browser.newPage({ viewport: {width:1440, height:900} })
  p.setDefaultTimeout(12000)
  p.on('pageerror', e => errors.push(e.message))
  return p
}
try {
  const host = await session()
  await host.goto(url)
  await host.getByText('v0.1.0',{exact:true}).waitFor()
  await host.getByTitle('在桌玩家').click()
  await host.locator('#player-list').waitFor()
  await host.getByTitle('在桌玩家').click()
  await host.locator('.actions .fold').click()
  await host.getByText('下一手',{exact:true}).waitFor()
  await host.getByRole('button',{name:'牌局记录'}).click()
  await host.locator('.hand-row input').first().check()
  await host.getByRole('button',{name:/AI 分析/}).click()
  await host.locator('.summary h3').filter({hasText:/优先回看|未发现/}).waitFor()
  console.log('训练桌、AI 行动、牌局记录、教练分析通过')
  await host.getByRole('button',{name:'牌桌',exact:true}).click()
  await host.getByTitle('邀请好友').click()
  await host.getByText('创建并邀请').click()
  const link = await host.getByLabel('邀请链接').inputValue()
  assert.equal(new URL(link).origin, new URL(url).origin)
  const guest = await session()
  await guest.goto(link)
  await guest.locator('.room-ui .primary').click()
  await host.getByText(/在线真人 · 2/).waitFor()
  await host.getByText('开始发牌').click()
  await host.locator('.actions .fold').click()
  await host.getByText('下一手',{exact:true}).waitFor()
  await guest.getByText('等待房主发牌',{exact:true}).waitFor()
  assert.equal(await host.locator('.actions b').innerText(),await guest.locator('.actions b').innerText())
  assert.deepEqual(errors,[])
  console.log('同源邀请、双会话开局和结算同步通过')
} finally {
  await browser.close()
}
