import { test, expect, webkit } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { PDFDocument } from 'pdf-lib'
import { button, ready } from './steps'
// WebKit's ephemeral profile loses Cache Storage entries when the last
// client leaves the origin. Use a fresh persistent profile for a cold return.
const pickupTest = test.extend({
  page: async ({ browserName, baseURL, viewport, page }, use) => {
    if (browserName !== 'webkit') return use(page)
    const context = await webkit.launchPersistentContext('', {
      baseURL,
      viewport,
      isMobile: true,
      hasTouch: true,
    })
    try {
      await use(await context.newPage())
    } finally {
      await context.close()
    }
  },
})
for (const interrupt of [false, true])
  pickupTest(
    interrupt
      ? 'Mac section survives job loss, reload and resume offline'
      : 'long paper uses encrypted parts and saves one offline recording',
    async ({ page: p }) => {
      test.skip(
        process.platform !== 'darwin' || !process.env.TEST_URL?.startsWith('http://127.0.0.1:'),
        'Isolated local Mac required',
      )
      test.setTimeout(180000)
      await ready(p)
      const pdf = await PDFDocument.create()
      pdf.addPage().drawText('Abstract. The lake was still.')
      await button(p, 'Add document').tap()
      await p.getByLabel('Select files').setInputFiles({
        name: 'Paper.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from(await pdf.save()),
      })
      await expect(p.locator('canvas').first()).toBeVisible()
      // Retain two spoken passages and 15,000 skipped paper cues without hours of synthesis.
      await p.evaluate(
        () =>
          new Promise<void>((resolve, reject) => {
            const req = indexedDB.open('doc-narrator')
            req.onsuccess = () => {
              const tx = req.result.transaction('docs', 'readwrite'),
                store = tx.objectStore('docs'),
                get = store.getAll()
              get.onsuccess = () => {
                const doc = get.result.find((d) => d.sourceName === 'Paper.pdf')
                doc.parts = Array.from({ length: 15002 }, (_, i) => ({
                  text: i === 0 ? 'Abstract.' : i === 15001 ? 'The lake was still.' : '123456789',
                  block: i,
                  page: 1,
                }))
                store.put(doc, doc.id)
              }
              tx.oncomplete = () => {
                req.result.close()
                resolve()
              }
              tx.onabort = () => reject(tx.error)
            }
          }),
      )
      await p.reload()
      await button(p, 'Process on Mac').tap()
      const input = p.getByLabel('Code from Show Mac Code.command')
      await expect(input).toBeVisible()
      const code = execFileSync(
        process.execPath,
        ['scripts/show-code.mjs', new URL(process.env.TEST_URL!).port],
        { encoding: 'utf8' },
      ).match(/[0-9]{8}/)?.[0]
      if (!code) throw Error('No pairing code')
      await input.fill(code)
      const parts: number[] = []
      p.on('request', (r) => {
        if (r.url().endsWith('/api/narration') && r.postDataJSON()?.part !== undefined)
          parts.push(r.postDataJSON().part)
      })
      const failPublish = !interrupt && process.env.DN_FAIL_PUBLISH === '1'
      if (failPublish)
        await p.evaluate(() => {
          const original = IDBDatabase.prototype.transaction
          IDBDatabase.prototype.transaction = function (stores, mode, opts) {
            if (
              mode === 'readwrite' &&
              Array.isArray(stores) &&
              stores.includes('tracks') &&
              stores.includes('chunks')
            ) {
              IDBDatabase.prototype.transaction = original
              throw new DOMException('Simulated library failure', 'QuotaExceededError')
            }
            return original.call(this, stores, mode, opts)
          }
          const fetchData = window.fetch.bind(window)
          window.fetch = async (url, init) => {
            if (
              url === '/api/narration' &&
              typeof init?.body === 'string' &&
              JSON.parse(init.body).part === 1
            )
              await new Promise((resolve) => setTimeout(resolve, 2500))
            return fetchData(url, init)
          }
        })
      const quota = !interrupt && process.env.DN_TEST_QUOTA === '1'
      if (quota)
        await p.evaluate(() => {
          const original = IDBObjectStore.prototype.add
          IDBObjectStore.prototype.add = function (value, key) {
            if (this.name === 'chunks' && String(key).startsWith('mac-audio/')) {
              IDBObjectStore.prototype.add = original
              throw new DOMException('Simulated storage pressure', 'QuotaExceededError')
            }
            return original.call(this, value, key)
          }
        })
      if (interrupt)
        await p.evaluate(() => {
          const original = window.fetch.bind(window)
          let stopped = false
          window.fetch = async (url, init) => {
            const result = await original(url, init)
            if (!stopped && url === '/api/narration' && typeof init?.body === 'string') {
              const body = JSON.parse(init.body)
              if (body.action === 'ack' && result.ok) {
                stopped = true
                await original(url, { ...init, body: JSON.stringify({ id: body.id, action: 'cancel' }) })
              }
            }
            return result
          }
        })
      await button(p, 'Prepare on Mac').tap()
      if (!interrupt && !quota && !failPublish) {
        await button(p, 'Show audio progress').tap()
        await expect(p.locator('.prep-details')).toContainText('Mac · You can lock the screen')
        await expect(p.locator('.prep-details')).not.toContainText('Keep app open')
        const reader = p.url()
        await p.goto('about:blank')
        await p.waitForTimeout(12000)
        await p.goto(reader)
      }
      if (quota) {
        await button(p, 'Show audio progress').tap()
        await expect(p.getByText(/Storage full.*Retrying/)).toBeVisible({ timeout: 90000 })
        expect(parts).toEqual([0])
      }
      if (interrupt) {
        await expect(p.getByText(/Saved through sentence 2000.*Resume in Process/)).toBeVisible({
          timeout: 90000,
        })
        await p.reload()
        await button(p, 'Process on Mac').tap()
        await expect(p.getByText(/Saved through sentence 2000 of 15002/)).toBeVisible()
        await button(p, 'Resume on Mac').tap()
      }
      if (failPublish) {
        const ring = p.locator('.prep').first()
        await expect(ring).toHaveAttribute('title', /Downloading section 2/, { timeout: 90000 })
        await expect(ring).not.toContainText('100%')
        await expect(p.getByText(/Could not prepare audio.*Simulated library failure/)).toBeVisible()
        await p.context().setOffline(true)
        await button(p, 'Voice and saved audio').tap()
        await expect(p.getByText('All sections downloaded')).toBeVisible()
        await button(p, 'Finish saving on this device').tap()
      }
      await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
      expect(parts).toEqual(interrupt ? [0, 1, 0] : [0, 1])
      await p.context().setOffline(true)
      await p.reload()
      await button(p, 'Play').tap()
      await expect(p.locator('.status-line')).toContainText('Sentence 15002 of 15002')
      await button(p, 'Audio options').tap()
      await expect(p.locator('article.source-row')).toHaveCount(1)
      const countSections = () =>
        p.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const req = indexedDB.open('doc-narrator')
              req.onsuccess = () => {
                const get = req.result
                  .transaction('chunks')
                  .objectStore('chunks')
                  .count(IDBKeyRange.bound('mac-audio/', 'mac-audio/\uffff'))
                get.onsuccess = () => {
                  resolve(get.result)
                  req.result.close()
                }
              }
            }),
        )
      expect(await countSections()).toBe(2)
      await p.locator('article.source-row').getByRole('button', { name: 'Delete' }).tap()
      await button(p, 'Confirm deletion').tap()
      await expect.poll(countSections).toBe(0)
    },
  )

test('200 page text PDF exceeds the old character limit and starts real Mac narration', async ({
  page: p,
}) => {
  test.skip(
    process.platform !== 'darwin' || !process.env.TEST_URL?.startsWith('http://127.0.0.1:'),
    'Isolated local Mac required',
  )
  test.setTimeout(180000)
  await ready(p)
  const pdf = await PDFDocument.create()
  for (let i = 0; i < 200; i++) {
    const page = pdf.addPage([612, 792])
    for (let j = 0; j < 40; j++)
      page.drawText(
        'The boat sailed past the lighthouse as the pale morning sun rose above the hills.',
        { x: 36, y: 750 - j * 17, size: 11 },
      )
  }
  await button(p, 'Add document').tap()
  await p.getByLabel('Select files').setInputFiles({
    name: 'Long book.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  })
  await expect(p.locator('.pdf-stage')).toHaveCount(200, { timeout: 90000 })
  const count = await p.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          const get = req.result.transaction('docs').objectStore('docs').getAll()
          get.onsuccess = () => {
            const d = get.result.find((d) => d.sourceName === 'Long book.pdf')
            resolve(d.parts.reduce((n: number, s: { text: string }) => n + s.text.length, 0))
            req.result.close()
          }
        }
      }),
  )
  console.log('Extracted characters', count)
  expect(count).toBeGreaterThan(450000)
  await button(p, 'Process on Mac').tap()
  const input = p.getByLabel('Code from Show Mac Code.command')
  await expect(input).toBeVisible()
  const code = execFileSync(
    process.execPath,
    ['scripts/show-code.mjs', new URL(process.env.TEST_URL!).port],
    { encoding: 'utf8' },
  ).match(/[0-9]{8}/)?.[0]
  if (!code) throw Error('Missing code')
  await input.fill(code)
  await button(p, 'Prepare on Mac').tap()
  await p.waitForFunction(
    () => JSON.parse(localStorage.getItem('macRecording') || '{}').completed >= 2,
    undefined,
    { timeout: 90000 },
  )
  await p.reload()
  await p.waitForFunction(
    () => JSON.parse(localStorage.getItem('macRecording') || '{}').completed >= 5,
    undefined,
    { timeout: 60000 },
  )
  // Opt in only on a dedicated local host. Stop the real test worker before
  // allowing the browser to fetch the first completed section.
  const host = process.env.DN_TEST_HOST_PID
  if (host && process.env.TEST_URL === 'http://127.0.0.1:4283') {
    await p.exposeFunction('stopTestWorker', () => {
      const listener = execFileSync('lsof', ['-nP', '-tiTCP:4283', '-sTCP:LISTEN'], {
        encoding: 'utf8',
      }).trim()
      expect(listener).toBe(host)
      const child = execFileSync('pgrep', ['-P', host, '-f', 'kokoro-worker.py'], {
        encoding: 'utf8',
      }).trim()
      expect(child).toMatch(/^[1-9][0-9]+$/)
      process.kill(Number(child), 'SIGKILL')
    })
    await p.evaluate(() => {
      const original = window.fetch.bind(window)
      let stopped = false
      window.fetch = async (url, init) => {
        if (
          !stopped &&
          url === '/api/narration' &&
          typeof init?.body === 'string' &&
          JSON.parse(init.body).action === 'audio'
        ) {
          stopped = true
          await (window as any).stopTestWorker()
          await new Promise((resolve) => setTimeout(resolve, 1500))
        }
        return original(url, init)
      }
    })
    await expect(p.getByText(/Mac stopped before the end.*Saved through sentence/)).toBeVisible({
      timeout: 90000,
    })
    await p.reload()
    await button(p, 'Process on Mac').tap()
    await expect(button(p, 'Resume on Mac')).toBeVisible()
    await button(p, 'Discard unfinished audio').tap()
    await button(p, 'Confirm discard').tap()
    await expect(button(p, 'Prepare on Mac')).toBeVisible()
    return
  }
  await button(p, 'Show audio progress').tap()
  await button(p, 'Cancel preparation').tap()
  await expect(p.locator('.prep')).toHaveCount(0)
})
