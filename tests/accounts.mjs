import {watchDealer, checkDeal} from './dealer.mjs'
import {checkTableScreen} from './fullscreen.mjs'
// Exercise account management against an isolated instance, never the live player database.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const dir=await mkdtemp(join(tmpdir(),'pocketlab-test-'))
const browser=await chromium.launch({channel:'chrome'})
const server=spawn(process.execPath,['../tests/training-server.mjs'],{cwd:'frontend',env:{
  ...process.env,PORT:'0',POCKETLAB_DATA:dir,ROOM_HOST:'127.0.0.1',ROOM_PUBLIC_URL:''
}})
try {
  let log=''
  for await(const chunk of server.stdout){
    log+=chunk
    if(log.includes('http://')) break
  }
  const url=log.match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  const admin=await browser.newPage()
  const player=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  for(const page of [admin,player]){
    page.setDefaultTimeout(10000)
    page.on('pageerror',e=>errors.push(e.message))
  }
  await admin.goto(url+'/admin/')
  await admin.getByLabel('管理密码').fill((await readFile(join(dir,'admin-password'),'utf8')).trim())
  await admin.locator('#auth button').click()
  await admin.locator('#users').waitFor()
  await admin.getByRole('link',{name:'邀请用户'}).click()
  const issue = async () => {
    await admin.getByText('生成邀请码',{exact:true}).click()
    await admin.locator('#invitation').waitFor()
    const code = await admin.locator('#new-code').inputValue()
    assert.match(code,/^[0-9]{6}$/)
    await admin.getByText('复制邀请码',{exact:true}).click()
    await admin.locator('#invite-feedback').filter({hasText:/复制/}).waitFor()
    await admin.locator('#close-invite').click()
    assert.equal(await admin.locator('#new-code').inputValue(),'')
    return code
  }
  const revoked = await issue()
  admin.once('dialog', d=>d.accept())
  await admin.getByText('撤销',{exact:true}).click()
  await admin.getByText('已撤销',{exact:true}).waitFor()
  const invitation = await issue()
  assert.notEqual(invitation, revoked)
  await player.goto(url)
  await player.getByText('立即注册').click()
  await player.getByPlaceholder('例如 Alice').fill('Alice')
  await player.getByPlaceholder('设置登录密码').fill('synthetic')
  await player.getByText('注册并登录').click()
  await player.getByRole('alert').filter({hasText:/6 位数字/}).waitFor()
  await player.getByLabel('注册邀请码').fill(revoked)
  await player.getByText('注册并登录').click()
  await player.getByRole('alert').filter({hasText:/邀请码无效/}).waitFor()
  await player.getByLabel('注册邀请码').fill(invitation)
  await player.getByText('注册并登录').click()
  await player.locator('.mode-picker').waitFor()
  await admin.getByLabel('刷新邀请记录').click()
  await admin.getByText('已使用',{exact:true}).waitFor()
  assert.ok((await admin.locator('#invitation-list').innerText()).includes('Alice'))
  const play=player.getByRole('button',{name:/和机器人玩/})
  await play.click()
  await player.getByText(/请先在管理后台/).waitFor()
  await admin.locator('a[href="#model"]').click()
  await admin.locator('[name=key]').fill('fake-test-key')
  await admin.locator('#settings button').last().click()
  await admin.getByText('模型配置已保存').waitFor()
  const chooseBlinds = async (label) => {
    await play.click()
    const picker = player.locator('.blind-picker')
    await picker.waitFor()
    assert.deepEqual(await picker.locator('button').allTextContents(),['10 / 20','50 / 100','100 / 200'])
    assert.equal(await picker.locator('[aria-pressed=true]').textContent(),'10 / 20')
    await picker.getByText(label,{exact:true}).click()
    await player.getByRole('button',{name:'开始训练'}).click()
    await player.locator('.actions .fold').waitFor()
    assert.equal(await player.locator('.toolbar .blind').innerText(),'盲注 '+label)
  }
  await chooseBlinds('10 / 20')
  await checkTableScreen(player, true)
  assert.deepEqual(await player.locator('.position-tags span').allTextContents(),['大盲 20','D 庄家','小盲 10'])
  await player.getByTitle('关闭音效').click()
  await player.reload()
  await chooseBlinds('100 / 200')
  assert.equal(await player.locator('.pot b').textContent(),'3,200')
  assert.equal(await player.getByLabel('自定义下注金额').inputValue(),'1400')
  await player.getByTitle('牌桌设置').click()
  await player.getByText('结束训练，重新选择玩法和盲注').click()
  await chooseBlinds('50 / 100')
  assert.equal(await player.locator('.pot b').textContent(),'1,600')
  assert.equal(await player.getByLabel('自定义下注金额').inputValue(),'800')
  assert.deepEqual(await player.locator('.position-tags span').allTextContents(),['大盲 100','D 庄家','小盲 50'])
  await watchDealer(player)
  await player.getByTitle('开启音效').click()
  await player.getByTitle('关闭音效').waitFor()
  await player.locator('.actions .fold').click()
  await player.getByRole('button',{name:'快速结算'}).click()
  await player.getByText('下一手',{exact:true}).waitFor()
  assert.equal(await player.getByText(/部分模型请求失败/).count(),0)
  await player.getByRole('button',{name:'结算明细'}).click()
  await player.locator('.settlement-detail').getByText(/净盈亏 -300/).waitFor()
  await player.locator('.dialog [aria-label=关闭]').click()
  assert.equal(await player.evaluate(()=>window.dealerTrace.flights),0)
  await player.getByText('下一手',{exact:true}).click()
  await checkDeal(player,12,6)
  assert.equal(await player.locator('.toolbar .blind').innerText(),'盲注 50 / 100')
  assert.equal(await player.getByLabel('自定义下注金额').inputValue(),'200')
  await player.locator('.sizing').getByText('全下',{exact:true}).click()
  await player.locator('.actions .primary').click()
  for (const label of ['翻牌','转牌','河牌','摊牌比大小','分配底池','摊牌 · 结算完成'])
    await player.locator('.settlement-copy strong').filter({hasText:label}).waitFor()
  await checkDeal(player,17,6)
  assert.equal(await player.locator('.awarded').count()>0,true)
  await player.setViewportSize({width:390,height:844})
  await player.getByRole('button',{name:'课程教学',exact:true}).click()
  await player.locator('.course-grid .lesson').waitFor()
  const widths=await player.locator('.syllabus').evaluate(async el=>{
    await document.fonts.ready
    return {page:document.documentElement.scrollWidth,right:el.getBoundingClientRect().right}
  })
  assert.equal(widths.page,390,'手机课程教学页出现横向滚动')
  assert.ok(widths.right<=390,'手机课程目录超出视口')
  console.log('手机课程教学页宽度',widths.page,'目录右边缘',widths.right)
  await player.setViewportSize({width:1440,height:900})
  await player.getByRole('button',{name:'数据分析',exact:true}).click()
  await player.getByRole('tab',{name:'牌局记录'}).click()
  assert.equal(await player.locator('.hand-row').filter({hasText:'盲注 50 / 100'}).count(),2)
  await player.locator('.hand-row input').first().check()
  await player.getByRole('button',{name:/AI 分析/}).click()
  await player.locator('.summary h3').filter({hasText:/优先回看|未发现/}).waitFor()
  await admin.locator('a[href="#users"]').click()
  await admin.locator('#refresh').click()
  const action=name=>admin.locator('#users tbody').getByText(name,{exact:true}).click()
  await action('重置密码')
  await admin.locator('#cancel').click()
  await action('重置密码')
  await admin.locator('#confirm').click()
  await admin.locator('#credentials').waitFor()
  const password=(await admin.locator('#credentials').inputValue()).split('密码：')[1]
  assert.match(password,/^\d{6}$/)
  await admin.locator('#done').click()
  async function enter(){
    await player.getByPlaceholder('输入账号').fill('Alice')
    await player.getByPlaceholder('输入登录密码').fill(password)
    await player.getByRole('button',{name:'登录',exact:true}).click()
  }
  await enter()
  await play.waitFor()
  for(const name of ['禁玩','解除禁玩','删除']){
    await action(name)
    await admin.locator('#confirm').click()
    await admin.locator('dialog').first().waitFor({state:'hidden'})
    await enter()
    if(name==='解除禁玩') await play.waitFor()
    else await player.getByRole('alert').filter({hasText:name==='删除'?/账号或密码错误/:/禁玩/}).waitFor()
  }
  assert.deepEqual(errors,[])
  console.log('注册、模型检查、训练复盘、重置、禁玩、解禁和删除通过')
} finally {
  await browser.close()
  if(server.kill()) await once(server,'exit')
  await rm(dir,{recursive:true,force:true})
}
