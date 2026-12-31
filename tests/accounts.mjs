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
const server=spawn(process.execPath,['server.js'],{cwd:'frontend',env:{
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
  await admin.locator('a[href="#invites"]').click()
  await admin.locator('#new').click()
  const code=await admin.locator('dialog[open] output').innerText()
  await admin.locator('#cancel').click()
  await player.goto(url)
  async function enter(){
    await player.getByPlaceholder('输入邀请码').fill(code)
    await player.getByRole('button',{name:'继续',exact:true}).click()
  }
  await enter()
  await player.getByLabel('玩家昵称').fill('林')
  await player.getByText('注册并进入牌桌').click()
  await player.getByText('v0.2.0',{exact:true}).waitFor()
  await player.getByTitle('在桌玩家').click()
  await player.locator('#player-list').waitFor()
  await player.getByTitle('在桌玩家').click()
  await player.locator('.actions .fold').click()
  await player.getByText('下一手',{exact:true}).waitFor()
  await player.getByRole('button',{name:'牌局记录'}).click()
  await player.locator('.hand-row input').first().check()
  await player.getByRole('button',{name:/AI 分析/}).click()
  await player.locator('.summary h3').filter({hasText:/优先回看|未发现/}).waitFor()
  await admin.locator('a[href="#users"]').click()
  for(const action of ['禁玩','解除禁玩','删除']){
    await admin.locator('#users tbody').getByText(action,{exact:true}).click()
    await admin.locator('#confirm').click()
    await admin.locator('dialog').waitFor({state:'hidden'})
    if(action==='解除禁玩'){
      await enter()
      await player.getByTitle('在桌玩家').waitFor()
    } else {
      await player.getByPlaceholder('输入邀请码').waitFor()
      await enter()
      await player.getByRole('alert').filter({hasText: action==='删除'?/无效/:/禁玩/}).waitFor()
    }
  }
  assert.deepEqual(errors,[])
  console.log('后台登录、邀请注册、训练复盘、禁玩、解禁和删除通过')
} finally {
  await browser.close()
  if(server.kill()) await once(server,'exit')
  await rm(dir,{recursive:true,force:true})
}
