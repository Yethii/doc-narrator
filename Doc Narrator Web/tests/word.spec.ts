import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { zipSync, strToU8 } from 'fflate'
import { ready, nav, button } from './steps'

function word(body: string) {
  return Buffer.from(
    zipSync({
      'word/document.xml': strToU8(
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
      ),
    }),
  )
}

test('offline Word import, live Kokoro, saved playback and original export', async ({ page: p }) => {
  test.setTimeout(210000)
  const input = 'The boat was green. It carried three apples. The sun was setting behind the hills.'
  const buffer =
    process.platform === 'darwin'
      ? execFileSync('/usr/bin/textutil', ['-convert', 'docx', '-stdin', '-stdout', '-format', 'txt'], {
          input,
        })
      : word(`<w:p><w:r><w:t>${input}</w:t></w:r></w:p>`)
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').tap()
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Boat.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    })
  await expect(p.locator('article.prose')).toContainText('It carried')
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2', { timeout: 60000 })
  await button(p, 'Pause').tap()
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
  await p.reload()
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 3')
  await button(p, 'Document options').tap()
  const dl = p.waitForEvent('download')
  await button(p, 'Save a copy').tap()
  expect((await readFile(await (await dl).path())).equals(buffer)).toBe(true)
})

test('shared Word structures and upgrade of an existing copy', async ({ page: p }) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  const doc =
    word(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Intro</w:t></w:r><w:r><w:t>duction</w:t></w:r></w:p>
 <w:p><w:pPr><w:numPr/></w:pPr><w:hyperlink><w:r><w:t>One item</w:t></w:r></w:hyperlink><w:del><w:r><w:t>removed</w:t></w:r></w:del><w:r><w:rPr><w:vanish/></w:rPr><w:t>hidden</w:t></w:r></w:p>
 <w:tbl><w:tr><w:tc><w:p><w:r><w:t>Alpha</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Beta</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`)
  await button(p, 'Send to Doc Narrator').tap()
  await p.getByLabel('Paste shared file here').evaluate(
    (input, text) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData }))
    },
    Buffer.from(zipSync({ 'Notes.DOCX': doc, 'Broken.docx': strToU8('bad') })).toString('base64'),
  )
  await expect(p.locator('.doc-row').filter({ hasText: 'Broken.docx' })).toContainText('Copy only')
  await p.locator('.doc-open').filter({ hasText: 'Notes' }).tap()
  await expect(p.locator('.prose .heading')).toHaveText('Introduction')
  await expect(p.locator('.prose .bullet')).toHaveText('One item')
  await expect(p.locator('.prose .table')).toHaveText('Alpha | Beta')
  await p.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          const tx = req.result.transaction('docs', 'readwrite')
          const store = tx.objectStore('docs')
          const list = store.getAll()
          list.onsuccess = () => {
            const d = list.result.find((d) => d.kind === 'Word')
            store.put({ ...d, kind: 'File', parts: [], title: 'Renamed' }, d.id)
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
  await expect(p.locator('.prose .heading')).toHaveText('Introduction')
  await expect(p.getByText('Renamed', { exact: true }).first()).toBeVisible()
})
