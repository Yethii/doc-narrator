import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { zipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { ready, button } from './steps'

async function saveCopy(p: Page, name: string, bytes: Buffer) {
  const output = p.waitForEvent('download')
  await button(p, 'Save a copy').click()
  const file = await output
  expect(file.suggestedFilename()).toEqual(name)
  expect((await readFile(await file.path())).equals(bytes)).toBe(true)
}

test('offline shortcut download, pasted selection, PDF reader, exact exports and deletion', async ({
  page: p,
  browserName,
}, info) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'iPhone setup').click()
  const result = p.waitForEvent('download')
  await p.getByText('Download iPhone shortcut').click()
  const installer = await result
  const fileName = 'Send to Doc Narrator.shortcut'
  expect(installer.suggestedFilename()).toBe(fileName)
  expect((await readFile(await installer.path())).equals(await readFile('public/' + fileName))).toBe(
    true,
  )
  const doc = await PDFDocument.create()
  doc.addPage().drawText('Travel notes from the north coast.')
  const pdf = Buffer.from(await doc.save())
  const binary = Buffer.alloc(719000, 217)
  const payload = Buffer.from(
    zipSync({ 'Trip.pdf': pdf, 'Archive.dat': binary, '__MACOSX/._Trip.pdf': pdf }),
  ).toString('base64')
  if (browserName === 'chromium') {
    await button(p, 'Close').click()
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    await p.evaluate(async (text) => navigator.clipboard.writeText(text), payload)
    await button(p, 'Paste shared file').click()
  } else {
    await p.getByLabel('Paste shared file here').evaluate((input, text) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData }))
    }, payload)
  }
  await expect(p.locator('.doc-row')).toHaveCount(6)
  await p.reload()
  await expect(p.locator('.doc-row').filter({ hasText: 'Archive.dat' })).toContainText('719 KB')
  await expect(p.locator('.doc-row').filter({ hasText: 'Archive.dat' })).toContainText('Copy only')
  await expect(p.locator('body')).toHaveJSProperty('scrollWidth', p.viewportSize()!.width)
  await p.screenshot({ path: info.outputPath('copies.png') })
  await p.locator('.doc-open').filter({ hasText: 'Archive.dat' }).click()
  await expect(p.getByRole('dialog').getByRole('button', { name: 'Open reader' })).toHaveCount(0)
  await saveCopy(p, 'Archive.dat', binary)
  await button(p, 'Delete document').click()
  await button(p, 'Confirm deletion').click()
  await expect(p.locator('.doc-row')).toHaveCount(5)
  await p.locator('.doc-open').filter({ hasText: 'Trip' }).click()
  await expect(p.locator('canvas')).toBeVisible()
  await button(p, 'Reading view').click()
  await expect(p.locator('.prose')).toContainText('Travel notes')
  await button(p, 'Document options').click()
  await saveCopy(p, 'Trip.pdf', pdf)
  await button(p, 'Delete document').click()
  await button(p, 'Confirm deletion').click()
  await expect(p.locator('.doc-row')).toHaveCount(4)
  await p.reload()
  await expect(p.locator('.doc-row')).toHaveCount(4)
  expect(
    await p.evaluate(async () => {
      const req = indexedDB.open('doc-narrator')
      return new Promise<number>((resolve) => {
        req.onsuccess = () => {
          const count = req.result.transaction('originals').objectStore('originals').count()
          count.onsuccess = () => resolve(count.result)
        }
      })
    }),
  ).toBe(0)
})

test('offline multipart share navigation and arbitrary file picker', async ({ page: p }) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').click()
  await p.locator('input[type=file]').setInputFiles({
    name: 'Folio.bin',
    buffer: Buffer.from('sample'),
    mimeType: 'application/octet-stream',
  })
  await expect(p.locator('.file-info')).toContainText('Saved copy · 6 B')
  await button(p, 'Close').click()
  await p.evaluate(() => {
    const form = document.createElement('form')
    form.method = 'post'
    form.enctype = 'multipart/form-data'
    form.action = '/share'
    const input = document.createElement('input')
    input.name = 'files'
    input.type = 'file'
    const data = new DataTransfer()
    data.items.add(new File(['A postcard from the sea.'], 'Letter.txt', { type: 'text/plain' }))
    input.files = data.files
    form.append(input)
    document.body.append(form)
    form.submit()
  })
  await expect(p.locator('.prose')).toContainText('A postcard from the sea.')
  expect(
    await p.evaluate(async () => (await (await caches.open('doc-share-inbox')).keys()).length),
  ).toBe(0)
  await p.reload()
  await expect(p.locator('.prose')).toContainText('A postcard from the sea.')
  await p.locator('.back').click()
  await expect(p.locator('.doc-row')).toHaveCount(6)
})
