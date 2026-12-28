import { expect, test, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { button, nav, ready } from './steps'

async function enter(page: Page) {
  await button(page, 'Listening mode').tap()
  const mode = page.getByRole('dialog', { name: 'Listening mode' })
  await expect(mode).toBeVisible()
  await expect(mode).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#000000')
  return mode
}

test('the offline recording keeps playing across the reader and listening mode', async ({ page }) => {
  await ready(page)
  await page.context().setOffline(true)
  await page.reload()
  await button(page, 'Play now').tap()
  const audio = page.locator('body > audio')
  const time = () => audio.evaluate((node: HTMLAudioElement) => node.currentTime)
  await expect.poll(time).toBeGreaterThan(0)
  const source = await audio.getAttribute('src')
  const mode = await enter(page)
  const current = mode.locator('.listening-current')
  const control = (name: string) => mode.getByRole('button', { name, exact: true })
  await expect(current).toContainText('It was half past five')
  await expect(mode.locator('.listening-next')).toContainText('By the time I reached')
  await control('Pause').tap()
  await expect(audio).toHaveJSProperty('paused', true)
  await control('Previous sentence').tap()
  await expect(current).toHaveText('The first thing I heard was the kettle.')
  await expect(control('Previous sentence')).toBeDisabled()
  await control('Forward 10 seconds').tap()
  await expect.poll(time).toBeCloseTo(10, 1)
  await control('Back 10 seconds').tap()
  await expect.poll(time).toBeCloseTo(0, 1)
  const scrub = mode.getByRole('slider', { name: 'Playback position' })
  await scrub.tap()
  await expect.poll(time).toBeGreaterThan(42)
  await expect.poll(time).toBeLessThan(46)
  await scrub.fill('19.2')
  await expect.poll(time).toBeCloseTo(19.2, 1)
  await expect(current).toHaveText('The tide was on its way out.')
  await scrub.press('ArrowRight')
  await expect.poll(time).toBeCloseTo(19.3, 1)
  await mode.getByLabel('Playback speed').selectOption('1.5')
  await expect(audio).toHaveJSProperty('playbackRate', 1.5)
  await control('Play').tap()
  await expect.poll(time).toBeGreaterThan(19.3)
  await control('Exit listening mode').tap()
  await expect(mode).toHaveCount(0)
  await expect(audio).toHaveAttribute('src', source!)
  await expect(audio).toHaveJSProperty('paused', false)
  await expect(button(page, 'Playback speed')).toHaveText('1.5×')
  await expect(page.locator('.sentence[data-current=true]')).toHaveText(
    'Each wave left a little more of the shore behind.',
  )
  await button(page, 'Pause').tap()
})

test('live speech uses sentence positions and respects reduced motion and the reader theme', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await ready(page)
  await button(page, 'Add document').tap()
  await button(page, 'Paste text').tap()
  await page.locator('textarea').fill('First line. Next line. Last line.')
  await button(page, 'Add to library').tap()
  await button(page, 'Reading settings').tap()
  await button(page, 'Light').tap()
  await button(page, 'Close').tap()
  const mode = await enter(page)
  const scrub = mode.getByRole('slider', { name: 'Sentence position' })
  await expect(mode.locator('.listening-current')).toHaveCSS('animation-name', 'none')
  await expect(mode.locator('.listening-next')).toHaveText('Next line.')
  await expect(mode.getByRole('button', { name: 'Forward 10 seconds' })).toHaveCount(0)
  await scrub.fill('2')
  await expect(mode.locator('.listening-current')).toHaveText('Last line.')
  await expect(mode.locator('.listening-next')).toHaveCount(0)
  await expect(mode.getByRole('button', { name: 'Next sentence' })).toBeDisabled()
  await scrub.press('ArrowLeft')
  await expect(scrub).toHaveAttribute('aria-valuetext', 'Sentence 2 of 3')
  const passage = mode.getByRole('region', { name: 'Current passage' })
  await passage.press('ArrowLeft')
  await expect(passage).toBeFocused()
  await expect(scrub).toHaveValue('0')
  await passage.press('ArrowRight')
  await expect(scrub).toHaveValue('1')
  await page.keyboard.press('Escape')
  await expect(mode).toHaveCount(0)
  await expect(page.locator('.reader')).toHaveCSS('background-color', 'rgb(251, 251, 248)')
  await expect(page.locator('meta[name=theme-color]')).toHaveAttribute('content', '#fbfbf8')
  await expect(page.locator('.sentence[data-current=true]')).toHaveText('Next line.')
})

test('a long unbroken passage scrolls without pushing controls off small screens', async ({ page }) => {
  await ready(page)
  await button(page, 'Add document').tap()
  await button(page, 'Paste text').tap()
  const line = 'W'.repeat(270) + '.'
  await page.locator('textarea').fill(line)
  await button(page, 'Add to library').tap()
  const mode = await enter(page)
  await expect(mode.locator('.listening-current')).toHaveText(line)
  await expect(mode.getByRole('slider')).toBeDisabled()
  for (const viewport of [
    { width: 320, height: 568 },
    { width: 740, height: 340 },
  ]) {
    await page.setViewportSize(viewport)
    for (const name of ['Exit listening mode', 'Play', 'Next sentence']) {
      await expect(mode.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    }
    expect(
      await mode.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
      ),
    ).toBeTruthy()
    const stage = mode.locator('.listening-stage')
    expect(
      await stage.evaluate((el) => {
        el.scrollTop = el.scrollHeight
        return el.scrollTop > 0 && el.scrollWidth <= el.clientWidth
      }),
    ).toBeTruthy()
  }
})

test('a PDF keeps its original view and follows sentence jumps back to the page', async ({ page }) => {
  await ready(page)
  const pdf = await PDFDocument.create()
  for (const text of ['Ships at anchor.', 'A bright sail appeared.']) {
    pdf.addPage([420, 580]).drawText(text, { x: 32, y: 490, size: 18 })
  }
  await button(page, 'Add document').tap()
  await page.locator('input[type=file]').setInputFiles({
    name: 'Harbor.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  })
  await expect(page.locator('canvas').first()).toBeVisible()
  const mode = await enter(page)
  await expect(mode.locator('.listening-current')).toHaveText('Ships at anchor.')
  await mode.getByRole('button', { name: 'Play', exact: true }).press('ArrowRight')
  await expect(mode.locator('.listening-current')).toHaveText('A bright sail appeared.')
  await mode.getByRole('button', { name: 'Exit listening mode' }).tap()
  await expect(button(page, 'Open reading view')).toBeVisible()
  await expect(page.getByLabel('Page', { exact: true })).toHaveValue('2')
})

test('offline Kokoro advances live sentences, finishes and replays in place', async ({ page }) => {
  test.skip(!existsSync('public/models/model_quantized.onnx'), 'Requires the optional local Kokoro pack')
  await ready(page)
  await nav(page, 'Offline models')
  await button(page, 'Install Kokoro 82M').tap()
  await expect(page.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(page, 'Close').tap()
  await page.context().setOffline(true)
  await page.reload()
  await button(page, 'Add document').tap()
  await button(page, 'Paste text').tap()
  await page.locator('textarea').fill('The map was blue. The river glowed in the early morning sun.')
  await button(page, 'Add to library').tap()
  const mode = await enter(page)
  const play = mode.getByRole('button', { name: 'Play', exact: true })
  await play.tap()
  await expect(mode.locator('.listening-current')).toHaveText(
    'The river glowed in the early morning sun.',
    { timeout: 45000 },
  )
  await expect(mode.locator('.listening-cue')).toHaveText('Finished')
  await play.tap()
  await expect(mode.locator('.listening-current')).toHaveText('The map was blue.')
  await expect(page.locator('body > audio')).toHaveJSProperty('paused', false)
  await mode.getByRole('button', { name: 'Pause' }).tap()
  await expect(page.locator('body > audio')).toHaveJSProperty('paused', true)
})
