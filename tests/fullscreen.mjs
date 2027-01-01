import assert from 'node:assert/strict'

export async function checkTableScreen(page, training = false) {
  const enter = page.getByRole('button', {name:'进入全屏', exact:true})
  const exit = page.getByRole('button', {name:'退出全屏', exact:true})
  const original = await page.locator('.arena .s0 .hand').innerText()
  const requests = []
  const track = request => {
    if (new URL(request.url()).pathname === '/api/training') requests.push(request.method())
  }
  page.on('request', track)
  await enter.click()
  await exit.waitFor()
  assert.ok(await page.evaluate(() => {
    const el = document.fullscreenElement
    const game = el?.querySelector('.game')?.getBoundingClientRect()
    return el?.classList.contains('table-screen') && game.width === innerWidth &&
      game.height === innerHeight && game.top === 0 && game.left === 0
  }))
  if (training) {
    await page.locator('.arena .s1 .plate').click()
    await page.locator('.table-screen .dialog').waitFor()
    await page.getByRole('button',{name:'关闭',exact:true}).click()
  }
  await exit.click()
  await enter.waitFor()
  assert.equal(await page.evaluate(() => !!document.fullscreenElement),false)
  await enter.click()
  await exit.waitFor()
  // Simulate the browser leaving full screen independently of our button.
  await page.evaluate(() => document.exitFullscreen())
  await enter.waitFor()
  assert.equal(await page.locator('main.focus').count(),0)
  if (training) {
    await page.evaluate(() => {
      const target = document.querySelector('main').parentElement
      target.requestFullscreen = () => Promise.reject(new DOMException('Not allowed','NotAllowedError'))
    })
    await enter.click()
    await page.getByText(/仅开启专注模式/).waitFor()
    assert.equal(await page.evaluate(() => !!document.fullscreenElement),false)
    await page.getByRole('button',{name:'退出专注模式'}).click()
    await page.evaluate(() => { delete document.querySelector('main').parentElement.requestFullscreen })
  }
  assert.equal(await page.locator('.arena .s0 .hand').innerText(), original)
  assert.deepEqual(requests,[])
  page.off('request',track)
}
