import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { button, ready } from './steps'
test('transfer real Mac PDF recording between libraries, offline playback and replacement', async ({
  page: p,
  browser,
}) => {
  test.skip(process.env.TEST_URL !== 'http://127.0.0.1:4287', 'Isolated Mac required')
  test.setTimeout(180000)
  await ready(p)
  const pdf = await PDFDocument.create()
  pdf.addPage().drawText('Morning arrived. The lake was peaceful. The small boat returned.')
  const source = { name: 'Lake.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
  async function pick(q: Page, file: typeof source) {
    await button(q, 'Add document').tap()
    await q.getByLabel('Select files').setInputFiles(file)
  }
  await pick(p, source)
  await button(p, 'Process on Mac').tap()
  const code = execFileSync(process.execPath, ['scripts/show-code.mjs', '4287'], {
    encoding: 'utf8',
  }).match(/[0-9]{8}/)![0]
  await p.getByLabel('Code from Show Mac Code.command').fill(code)
  await button(p, 'Prepare on Mac').tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
  await button(p, 'Next sentence').tap()
  await button(p, 'Bookmark sentence').tap()
  await p.getByRole('textbox').fill('Saved note')
  await button(p, 'Save bookmark').tap()
  await button(p, 'Document options').tap()
  await button(p, 'Share document and audio').tap()
  await button(p, 'Prepare transfer').tap()
  const wait = p.waitForEvent('download')
  await button(p, 'Save transfer ZIP').tap()
  const f = await wait
  const file = {
    name: f.suggestedFilename(),
    mimeType: 'application/zip',
    buffer: await readFile(await f.path()),
  }
  expect(file.name).toContain('.narrator.zip')
  const q = await browser.newPage({
    baseURL: process.env.TEST_URL,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  await ready(q)
  await q.context().setOffline(true)
  await pick(q, file)
  await button(q, 'Import and open').tap()
  await expect(q.locator('.voice-btn')).toContainText('Saved audio')
  await q.reload()
  await expect(q.locator('.status-line')).toContainText('Sentence 2')
  await button(q, 'Edit bookmark').tap()
  await expect(q.getByRole('textbox')).toHaveValue('Saved note')
  await button(q, 'Close').tap()
  await button(q, 'Play').tap()
  await expect(q.locator('.status-line')).toContainText('Sentence 3')
  await q.locator('.back').tap()
  await pick(q, file)
  await expect(q.getByText(/Identical audio already saved/)).toBeVisible()
  await button(q, 'Cancel').tap()
  await pick(q, file)
  await q.getByLabel('Document conflict').selectOption('replace')
  await q.getByLabel('Recording conflict').selectOption({ index: 2 })
  await button(q, 'Review replacement').tap()
  const inventory = () =>
    q.evaluate(async () => {
      const request = <T>(r: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          r.onsuccess = () => resolve(r.result)
          r.onerror = () => reject(r.error)
        })
      const db = await request(indexedDB.open('doc-narrator'))
      try {
        const stores = ['docs', 'tracks', 'chunks', 'originals', 'meta']
        const tx = db.transaction(stores)
        return await Promise.all(stores.map((name) => request(tx.objectStore(name).getAllKeys())))
      } finally {
        db.close()
      }
    })
  const before = await inventory()
  await q.evaluate(() => {
    const original = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (value, key) {
      const req = original.call(this, value, key)
      if (this.name === 'tracks') {
        IDBObjectStore.prototype.add = original
        req.addEventListener('success', () => this.transaction.abort())
      }
      return req
    }
  })
  await button(q, 'Confirm replacement').tap()
  await expect(q.getByRole('dialog').getByRole('alert')).toBeVisible()
  expect(await inventory()).toEqual(before)
  await button(q, 'Confirm replacement').tap()
  await button(q, 'Audio options').tap()
  await expect(q.locator('article.source-row')).toHaveCount(1)
  const after = await inventory()
  expect(after.map((keys) => keys.length)).toEqual(before.map((keys) => keys.length))
  expect(after[1]).not.toEqual(before[1])
  expect(after[2]).not.toEqual(before[2])
  await button(q, 'Close').tap()
  await q.locator('.back').tap()
  await expect(q.locator('.doc-row').filter({ hasText: 'Lake' })).toHaveCount(1)
  await q.close()
  const r = await browser.newPage({ baseURL: process.env.TEST_URL, hasTouch: true })
  await ready(r)
  await pick(r, { ...source, name: 'Renamed.pdf' })
  await expect(r.locator('.pdf-stage').first()).toBeVisible()
  await r.locator('.back').tap()
  await pick(r, file)
  await expect(r.getByText('Document already on this device')).toBeVisible()
  await button(r, 'Apply and open').tap()
  await expect(r.locator('.voice-btn')).toContainText('Saved audio')
  await r.locator('.back').tap()
  await expect(r.locator('.doc-row').filter({ hasText: 'Renamed' })).toHaveCount(1)
  const damaged = Buffer.from(file.buffer)
  damaged[damaged.indexOf('%PDF') + 5] ^= 1
  await pick(r, { ...file, buffer: damaged })
  await expect(r.getByText(/Incomplete or incompatible/)).toBeVisible()
  await r.close()
})
