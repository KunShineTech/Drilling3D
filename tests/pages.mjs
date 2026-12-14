import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

// Resolve *only* the deployed files. A root-relative request cannot fall back to Vite or .NET.
const url = 'https://example.invalid/Drilling3D/'
const files = new Map([[url, 'dist-pages/index.html']])
for (const file of readdirSync('dist-pages', { recursive: true })) {
  files.set(new URL(file, url).href, 'dist-pages/' + file)
}
const browser = await chromium.launch({
  channel: process.platform === 'win32' ? 'msedge' : 'chrome',
  args: process.env.CI ? ['--use-angle=swiftshader'] : [],
})
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const request = route.request().url()
    const path = files.get(request)
    if (path) return route.fulfill({ path })
    errors.push('Unexpected URL: ' + request)
    return route.abort()
  })
  const assets = new Map()
  page.on('response', (response) => assets.set(response.url(), response))
  await page.goto(url)
  await page.locator('main canvas').waitFor()
  const modes = await page.locator('.modes button').allTextContents()
  assert.deepEqual(
    modes.map((name) => name.trim()),
    ['时序回放', '全井深度'],
  )
  assert.equal(await page.locator('nav button').count(), 7)
  await page.locator('.modes button').nth(1).click()
  await page.locator('.trace input').fill('10825')
  assert.match(await page.locator('.md').innerText(), /3339.08/)
  await page.locator('nav button').nth(1).click()
  for (const file of ['forge.json', 'rig.glb', 'bit.glb']) {
    const response = assets.get(url + file) ?? (await page.waitForResponse(url + file))
    assert.equal(response.status(), 200)
    if (response.url().endsWith('.glb')) {
      assert.equal((await response.body()).toString('ascii', 0, 4), 'glTF')
    }
  }
  assert.deepEqual(errors, [])
  console.log('Pages subpath, replay, survey data and both GLB files OK')
} finally {
  await browser.close()
}
