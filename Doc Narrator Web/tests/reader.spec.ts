import { execFileSync } from 'node:child_process'
import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { button, ready } from './steps'

test('dark theme, vertical scroll, single-page preference and updates', async ({ page: p }, info) => {
  await ready(p)
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'Dark')
  await expect(p.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(button(p, 'Send to Doc Narrator')).toBeVisible()
  const pdf = await PDFDocument.create()
  for (let i = 0; i < 12; i++)
    pdf
      .addPage([480, 620])
      .drawText('A story from chapter ' + (i + 1) + '.', { x: 25, y: 530, size: 20 })
  await button(p, 'Add document').tap()
  await p.locator('input[type=file]').setInputFiles({
    name: 'Pages.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  })
  const sheets = p.locator('.pdf-stage')
  const selector = p.getByLabel('Page', { exact: true })
  await expect(p.locator('.reader')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(sheets).toHaveCount(12)
  await expect(sheets.first().locator('canvas')).toBeVisible()
  await expect(sheets.first().locator('canvas')).toHaveCSS('filter', /invert/)
  await expect(button(p, 'Open reading view')).toBeVisible()
  await p.locator('.pages').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(selector).toHaveValue('12')
  await expect(sheets.last().locator('canvas')).toBeVisible()
  expect(await p.locator('canvas').count()).toBeLessThan(6)
  await selector.selectOption('6')
  await expect(sheets.nth(5).locator('.pdf-hit').first()).toBeInViewport()
  await expect(selector).toHaveValue('6')
  await p.screenshot({ path: info.outputPath('vertical.png') })
  await button(p, 'Reading settings').tap()
  await button(p, 'Check for updates').tap()
  await expect(p.getByRole('dialog')).toContainText('latest version')
  await button(p, 'Single page').tap()
  await button(p, 'Light').tap()
  await button(p, 'Close').tap()
  await expect(sheets).toHaveCount(1)
  await expect(selector).toHaveValue('6')
  await button(p, 'Next page').tap()
  await expect(selector).toHaveValue('7')
  await p.context().setOffline(true)
  await p.reload()
  await expect(sheets).toHaveCount(1)
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'Light')
  await button(p, 'Reading settings').tap()
  await button(p, 'Vertical scroll').tap()
  await button(p, 'Dark').tap()
  await p.getByLabel('Darken PDF pages in dark mode').tap()
  await button(p, 'Close').tap()
  await expect(sheets).toHaveCount(12)
  await expect(sheets.first().locator('canvas')).toHaveCSS('filter', 'none')
})

test('Mac job survives page reload, then plays as a single offline MP3', async ({ page: p }, info) => {
  test.skip(
    !process.env.TEST_URL || process.platform !== 'darwin',
    'Requires the native launcher on a Mac.',
  )
  await ready(p)
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.getByPlaceholder('Untitled document').fill('Private title')
  await p
    .locator('textarea')
    .fill('The boat was green. It carried three apples. The sun was setting behind the hills.')
  await button(p, 'Add to library').tap()
  await button(p, 'Prepare audio').tap()
  await expect(button(p, 'Prepare on Mac')).toBeVisible()
  await p.screenshot({ path: info.outputPath('mac.png') })
  const input = p.getByLabel('Code from Show Mac Code.command')
  if (await input.isVisible()) {
    const code = execFileSync(process.execPath, ['scripts/show-code.mjs'], { encoding: 'utf8' }).match(
      /[0-9]{8}/,
    )?.[0]
    if (!code) throw Error('Start the Mac helper before testing paired narration.')
    await input.fill(code)
  }
  const sent = p.waitForRequest((req) => req.method() === 'POST' && req.url().endsWith('/api/narration'))
  await button(p, 'Prepare on Mac').tap()
  const body = (await sent).postDataJSON()
  expect(body.lines).toHaveLength(3)
  expect(body).not.toHaveProperty('title')
  await p.waitForFunction(() => localStorage.getItem('macRecording') !== null)
  await p.reload()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 60000 })
  await expect.poll(() => p.evaluate(() => localStorage.getItem('macRecording'))).toBeNull()
  await p.context().setOffline(true)
  await p.reload()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio')
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  await expect(p.locator('.status-line')).toContainText('Sentence 3')
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Audio options').tap()
  const download = p.waitForEvent('download')
  await button(p, 'Save MP3').tap()
  await (await download).saveAs(info.outputPath('native.mp3'))
})

test('on-device preparation runs with a pending wake request and shows sub-percent progress', async ({
  page: p,
}, info) => {
  const { nav } = await import('./steps')
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await p.evaluate(() =>
    Object.defineProperty(navigator, 'wakeLock', { value: { request: () => new Promise(() => {}) } }),
  )
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.locator('textarea').fill('The sun is rising over the lake. '.repeat(151))
  await button(p, 'Add to library').tap()
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.prep')).toContainText(/Sentence [2-9]\d* of 151/, { timeout: 60000 })
  await expect(p.locator('.prep')).not.toContainText('· 0%')
  await p.screenshot({ path: info.outputPath('progress.png') })
  await button(p, 'Cancel preparation').tap()
  await expect(p.locator('.prep')).toHaveCount(0)
})
