import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { PDFDocument } from 'pdf-lib'
import { button, ready } from './steps'
test('long paper uses encrypted parts and saves one offline recording', async ({ page: p }) => {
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
  await button(p, 'Prepare on Mac').tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
  expect(parts).toEqual([0, 1])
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
})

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
  await button(p, 'Show audio progress').tap()
  await button(p, 'Cancel preparation').tap()
  await expect(p.locator('.prep')).toHaveCount(0)
})
