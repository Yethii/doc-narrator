import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { button, ready } from './steps'

test.use({ hasTouch: true, deviceScaleFactor: 2, viewport: { width: 834, height: 1194 } })
test('tablet reader toolbar stays opaque and unchanged above scrolling pages', async ({
  page: p,
}, info) => {
  await ready(p)
  const pdf = await PDFDocument.create()
  for (let i = 1; i <= 8; i++) {
    const page = pdf.addPage([500, 620])
    page.drawText('A walk beside the river on day ' + i + '.', { x: 30, y: 540 })
  }
  await button(p, 'Add document').tap()
  await p
    .getByLabel('Select files')
    .setInputFiles({
      name: 'A walk beside the river.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    })
  const bar = p.locator('.reader-nav'),
    pages = p.locator('.pages')
  await expect(p.locator('canvas').first()).toBeVisible()
  await p.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [834, 1194],
    [1194, 834],
  ]) {
    await p.setViewportSize({ width, height })
    await expect(bar).toHaveCSS('background-color', 'rgb(0, 0, 0)')
    await expect(bar).toHaveCSS('filter', 'none')
    await expect(bar).toHaveCSS('backdrop-filter', 'none')
    // Tablet emulation has no system inset. Preserve the original PDF viewport.
    expect((await bar.boundingBox())!.y).toBe(0)
    const viewport = await pages.boundingBox()
    const original = await p.addStyleTag({
      content: '.reader-nav { position: static; z-index: auto; flex: initial; background: transparent }',
    })
    expect(await pages.boundingBox()).toEqual(viewport)
    await original.evaluate((el) => el.remove())
    await expect(button(p, 'Listening mode')).toBeInViewport()
    const before = await bar.screenshot({ path: info.outputPath('toolbar-' + width + '.png') })
    await pages.evaluate((el) => {
      el.scrollTop = el.scrollTop > 0 ? 0 : el.scrollHeight
    })
    await expect(p.getByLabel('Page', { exact: true })).toHaveValue(width === 834 ? '8' : '1')
    expect((await bar.screenshot()).equals(before)).toBe(true)
  }
  await button(p, 'Open reading view').tap()
  await button(p, 'Reading settings').tap()
  await button(p, 'Light').tap()
  await button(p, 'Close').tap()
  await expect(bar).not.toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await button(p, 'Listening mode').tap()
  await button(p, 'Exit listening mode').tap()
  await expect(bar).toBeVisible()
})
