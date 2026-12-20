import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('public/listen', { recursive: true })
const server = await createServer({
  server: { host: '127.0.0.1', port: 5199, strictPort: true, watch: null },
  optimizeDeps: { entries: ['scripts/bake.html'] },
})
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  page.on('console', (m) => console.log(m.text().slice(0, 500)))
  page.on('pageerror', (e) => console.log('Error', String(e).slice(0, 500)))
  page.on('requestfailed', (r) => console.log('failed', r.url().slice(0, 200)))
  const tracks = {}
  await page.exposeFunction('saveTrack', (id, { bytes, ...meta }) => {
    if (!/^sample-[0-9]+$/.test(id)) throw Error('Invalid sample id')
    tracks[id] = meta
    writeFileSync('public/listen/' + id + '.mp3', Buffer.from(bytes, 'base64'))
  })
  await page.goto('http://127.0.0.1:5199/scripts/bake.html')
  await page.waitForFunction(() => typeof window.bake === 'function')
  await page.evaluate(() => window.bake())
  writeFileSync('src/data/sample-audio.json', JSON.stringify(tracks, null, 2) + '\n')
} finally {
  await browser.close()
  await server.close()
}
