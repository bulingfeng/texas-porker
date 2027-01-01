import assert from 'node:assert/strict'

// Inspect only decorative nodes and visibility, never player card values.
export async function watchDealer(page) {
  await page.evaluate(() => {
    const trace = window.dealerTrace = { flights:0, poses:0, leaks:0, hidden:0 }
    const observer = new MutationObserver(records => {
      for (const r of records) {
        if (r.attributeName === 'transform' && r.target.matches('.deal-wrist'))
          trace.poses++
        for (const n of r.addedNodes) {
          if (!n.matches?.('.deal-flight')) continue
          trace.flights++
          if (n.textContent || n.getAttribute('aria-hidden') !== 'true' ||
              n.isConnected && getComputedStyle(n).pointerEvents !== 'none') trace.leaks++
        }
      }
      const cards = Array.from(document.querySelectorAll('.seat .hand .card'))
      const hidden = cards.filter(c => c.style.visibility === 'hidden')
      trace.hidden = Math.max(trace.hidden,hidden.length)
    })
    observer.observe(document.body,{childList:true,attributes:true,subtree:true,
      attributeFilter:['style','transform']})
  })
}

export async function checkDeal(page, count, seats) {
  await page.waitForFunction(n =>
    window.dealerTrace.flights >= n && !document.querySelector('.dealer-rig.dealing'), count)
  const t = await page.evaluate(() => window.dealerTrace)
  assert.equal(t.flights,count)
  assert.ok(t.poses > 2)
  assert.equal(t.hidden, seats*2)
  assert.equal(t.leaks,0)
  assert.equal(await page.locator('.deal-flight').count(),0)
  assert.equal(await page.locator('.arena .hand .card:visible').count(),seats*2)
}
