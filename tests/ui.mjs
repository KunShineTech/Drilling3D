import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
fs.mkdirSync('work', { recursive: true })
const base = 'http://127.0.0.1:5188'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(8000)
const errors = [],
  assets = new Set()
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
  if (r.url().endsWith('glb')) assets.add(r.url())
})
const snap = async (name) => page.screenshot({ path: 'work/s' + name + '.jpg', quality: 90 })
const select = async (i) => {
  await page.locator('nav button').nth(i).click()
  await page.waitForTimeout(350)
}
const click = (s) => page.locator(s).first().click()
const sample = {
  well: '16A',
  ts: Date.now(),
  md: 2222,
  rop: 3,
  wob: 33,
  rpm: 100,
  flow: 35,
  pressure: 28,
  torque: 13,
  onBottom: true,
}
const send = async (s) =>
  (
    await fetch(base + '/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(s),
    })
  ).status
try {
  await page.goto(base)
  await page.locator('main canvas').waitFor()
  console.log(
    'GPU',
    await page.evaluate(() => {
      const gl = document.querySelector('main canvas').getContext('webgl2')
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  for (let i = 0; i < 7; i++) {
    await select(i)
    await snap(i)
    if ([0, 4].includes(i)) {
      await click('.play')
      await page.waitForTimeout(2450)
      await click('button[title="显示设置"]')
      console.log(i, await page.locator('article p').nth(2).innerText())
      await click('.close')
      await click('.play')
    }
  }
  assert.equal(assets.size, 2)
  await click('.editor .link')
  assert.match(await page.locator('textarea').inputValue(), /垂深/)
  await page.locator('textarea').fill('从井口到深部，剖面显示多层套管和井眼轨迹。')
  const download = page.waitForEvent('download', { timeout: 65000 })
  await click('.primary')
  if (!process.env.FULL_MOVIE) {
    await page.waitForTimeout(2100)
    await click('.play')
  }
  const d = await download
  await d.saveAs('work/demo.webm')
  assert.ok(fs.statSync('work/demo.webm').size > 10000)
  await page.route('**/preview.webm', (route) =>
    route.fulfill({ path: 'work/demo.webm', contentType: 'video/webm' }),
  )
  const info = await page.evaluate(async () => {
    const video = document.createElement('video')
    const result = new Promise((resolve) => {
      video.onloadeddata = () => resolve([video.videoWidth, video.videoHeight])
      video.onerror = () => resolve(null)
    })
    video.src = '/preview.webm'
    return result
  })
  assert.deepEqual(info, [1280, 720])
  await select(0)
  await page.locator('.modes button').nth(1).click()
  await page.locator('.trace input').fill('10825')
  assert.match(await page.locator('.md').innerText(), /3339.08/)
  await page.locator('.modes button').nth(2).click()
  await page.locator('footer').filter({ hasText: '等待数据' }).waitFor()
  assert.equal(await send({ ...sample, md: -1 }), 400)
  sample.ts = Date.now()
  assert.equal(await send(sample), 200)
  assert.equal(await send(sample), 409)
  await page.waitForFunction(() => document.querySelector('.md').innerText.includes('2222'))
  let start = performance.now()
  for (let i = 1; i <= 100; i++) {
    await page.waitForTimeout(10)
    assert.equal(await send({ ...sample, ts: Date.now(), md: 2222 + i }), 200)
  }
  await page.waitForFunction(() => document.querySelector('.md').innerText.includes('2322'))
  console.log('100 packets to final displayed MD (ms)', Math.round(performance.now() - start))
  await page.locator('footer').filter({ hasText: '数据过期' }).waitFor()
  await page.locator('.modes button').first().click()
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(500)
  await snap('small')
  const png = page.waitForEvent('download')
  await click('[title^=导出透明]')
  await (await png).saveAs('work/3d.png')
  assert.ok(fs.statSync('work/3d.png').size > 10000)
  assert.deepEqual(errors, [])
  console.log('All UI checks passed')
} finally {
  await browser.close()
}
