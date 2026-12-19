import { test, expect, type Page } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'

import { button, nav, ready } from './steps'
async function pdf() {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const text of [
    'A green boat entered the harbor. Four birds flew by.',
    'A blue boat left the harbor. The lighthouse was white.',
  ]) {
    const page = pdf.addPage([500, 620])
    page.drawText(text, { x: 40, y: 540, size: 15, font })
    page.drawText('Harbor notes from the pier.', { x: 40, y: 490, size: 16, font })
  }
  return Buffer.from(await pdf.save())
}
test('offline launch, complete audio, progress, bookmarks and local search', async ({
  page: p,
}, info) => {
  await ready(p)
  await p.screenshot({ path: info.outputPath('library.png'), fullPage: true })
  expect(await p.evaluate(() => document.body.scrollWidth <= innerWidth)).toBeTruthy()
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Play now').click()
  await expect(p.locator('.sentence[data-current=true]')).toHaveAttribute('data-index', '1', {
    timeout: 16000,
  })
  await button(p, 'Pause').click()
  await button(p, 'Next sentence').click()
  await expect(p.locator('.sentence[data-current=true]')).toHaveAttribute('data-index', '2')
  await p.screenshot({ path: info.outputPath('reader.png') })
  await button(p, 'Bookmark sentence').click()
  await p.getByRole('textbox').fill('Sea mist')
  await button(p, 'Save bookmark').click()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await p.reload()
  await expect(p.locator('.sentence[data-current=true]')).toHaveAttribute('data-index', '2')
  await button(p, 'Edit bookmark').click()
  await expect(p.getByRole('textbox')).toHaveValue('Sea mist')
  await button(p, 'Close').click()
  await p.locator('.back').click()
  await nav(p, 'Bookmarks')
  await expect(p.locator('.mark-row')).toContainText('Sea mist')
  await nav(p, 'Library')
  await p.getByPlaceholder('Search documents').fill('snail')
  await expect(p.locator('.doc-row')).toHaveCount(1)
  await expect(p.locator('.doc-row')).toContainText('A Garden After Dark')
})
test('import PDF while offline, switch views and pages, add formatted text, rename and delete', async ({
  page: p,
}, info) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').click()
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'Harbor notes.pdf', mimeType: 'application/pdf', buffer: await pdf() })
  await expect(p.locator('canvas')).toBeVisible()
  await expect(p.locator('.pdf-hit.on')).toHaveCount(1)
  await button(p, 'Next page').click()
  await expect(p.locator('.pdf-hit').first()).toHaveAttribute('title', 'A blue boat left the harbor.')
  await p.screenshot({ path: info.outputPath('pdf.png') })
  await button(p, 'Reading view').click()
  await expect(p.locator('.prose')).toContainText('Four birds flew by.')
  await button(p, 'Next sentence').click()
  await button(p, 'Original PDF').click()
  await expect(p.locator('.pdf-hit.on')).toHaveAttribute('title', 'Four birds flew by.')
  await p.reload()
  await expect(p.locator('.pdf-hit.on')).toHaveAttribute('title', 'Four birds flew by.')
  await p.locator('.back').click()
  await button(p, 'Add document').click()
  await button(p, 'Paste text').click()
  await p.getByPlaceholder('Untitled document').fill('Journal')
  await p
    .locator('textarea')
    .fill(
      '# Rain\n\nToday was **wet**. Tomorrow will be sunny.\n\n|Place|Weather|\n|---|---|\n|Paris|Rain|',
    )
  await button(p, 'Add to library').click()
  await expect(p.locator('.prose')).toContainText('Today was wet.')
  await expect(p.locator('.table').last()).toContainText('Paris | Rain')
  await button(p, 'Document options').click()
  await button(p, 'Rename').click()
  await p.getByRole('textbox').fill('Forecast')
  await button(p, 'Save title').click()
  await expect(p.locator('.prose h1')).toHaveText('Forecast')
  await button(p, 'Document options').click()
  await button(p, 'Delete document').click()
  await button(p, 'Confirm deletion').click()
  await expect(p.locator('.doc-row')).toHaveCount(5)
  await p.reload()
  await expect(p.locator('.doc-row')).toHaveCount(5)
})
test('saved HTML, local topic search, favorites and playback preferences', async ({ page: p }) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').click()
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'pond.html',
      mimeType: 'text/html',
      buffer: Buffer.from(
        '<html><head><title>The pond</title></head><body><article><h1>The pond</h1><p>The canal winds down to a silent pond. A frog sits on the bank.</p><p>The pond is blue on a clear day, with trees reflected in the water.</p></article></body></html>',
      ),
    })
  await expect(p.locator('.prose')).toContainText('A frog sits on the bank.')
  await button(p, 'Ask document').click()
  await p.getByPlaceholder('Find a topic').fill('frog')
  await p.locator('.excerpt').first().click()
  await expect(p.locator('[data-current=true]')).toContainText('frog')
  await button(p, 'Playback speed').click()
  await button(p, '1.25×').click()
  await button(p, 'Document options').click()
  await button(p, 'Add to favorites').click()
  await p.locator('.back').click()
  await nav(p, 'Favorites')
  await expect(p.locator('.doc-row')).toHaveCount(1)
  await p.locator('.doc-open').click()
  await p.reload()
  await expect(p.locator('.rate')).toHaveText('1.25×')
})
