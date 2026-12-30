import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { execFileSync } from 'node:child_process'
import { button, ready } from './steps'

test('browse a PDF during offline MP3 playback, locate without seeking, then tap to jump', async ({
  page: p,
}) => {
  test.skip(process.env.TEST_URL !== 'http://127.0.0.1:4287', 'Dedicated local Kokoro host required')
  test.setTimeout(180000)
  await ready(p)
  const pdf = await PDFDocument.create()
  for (const word of ['first', 'second', 'third', 'fourth', 'last'])
    pdf
      .addPage([500, 720])
      .drawText('The ' + word + ' boat crossed the lake early in the morning.', {
        x: 20,
        y: 550,
        size: 15,
      })
  await button(p, 'Add document').tap()
  await p
    .getByLabel('Select files')
    .setInputFiles({
      name: 'Boats.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await pdf.save()),
    })
  const locate = button(p, 'Locate current sentence')
  for (const width of [320, 390, 834, 1194]) {
    await p.setViewportSize({ width, height: 834 })
    await expect(locate).toBeInViewport()
    expect(await p.locator('.pdf-bar').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await button(p, 'Process on Mac').tap()
  const code = execFileSync(process.execPath, ['scripts/show-code.mjs', '4287'], {
    encoding: 'utf8',
  }).match(/[0-9]{8}/)![0]
  await p.getByLabel('Code from Show Mac Code.command').fill(code)
  await button(p, 'Prepare on Mac').tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 100000 })
  await p.context().setOffline(true)
  await p.reload()
  const pane = p.locator('.pages'),
    status = p.locator('.status-line'),
    selector = p.getByLabel('Page', { exact: true })
  await expect(p.locator('.pdf-hit.on').first()).toBeInViewport()
  await button(p, 'Play').tap()
  await expect(button(p, 'Pause')).toBeVisible()
  await p.evaluate(() => {
    const a = document.querySelector('body > audio')!
    for (const event of ['pause', 'seeking'])
      a.addEventListener(event, () => a.setAttribute('data-interrupted', event))
  })
  await pane.evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(selector).toHaveValue('5')
  await expect(status).toContainText('Sentence 2 of 5', { timeout: 10000 })
  await expect(selector).toHaveValue('5')
  await locate.tap()
  await expect(p.locator('[data-pdf-page="2"] .pdf-hit.on').first()).toBeInViewport()
  await expect(status).toContainText('Sentence 3 of 5', { timeout: 10000 })
  await expect(p.locator('[data-pdf-page="3"] .pdf-hit.on').first()).toBeInViewport()
  expect(await p.locator('body > audio').getAttribute('data-interrupted')).toBeNull()
  await selector.selectOption('5')
  await p.locator('[data-pdf-page="5"] .pdf-hit').first().tap()
  await expect(status).toContainText('Sentence 5 of 5')
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Pause').tap()
  await selector.selectOption('1')
  await locate.tap()
  await expect(p.locator('[data-pdf-page="5"] .pdf-hit.on').first()).toBeInViewport()
  await expect(button(p, 'Play')).toBeVisible()
})
