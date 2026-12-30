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
  for (const name of ['Midnight', 'Graphite', 'Ember', 'Plum']) {
    await button(p, name).tap()
    await expect(p.locator('html')).toHaveAttribute('data-theme', name)
    await expect(sheets.first().locator('canvas')).toHaveCSS('filter', /invert/)
  }
  await button(p, 'Close').tap()
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'Plum')
  await button(p, 'Reading settings').tap()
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
  await p.locator('input[type=file]').setInputFiles({
    name: 'Private title.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: execFileSync(
      '/usr/bin/textutil',
      ['-convert', 'docx', '-stdin', '-stdout', '-format', 'txt'],
      {
        input: 'The boat was green. It carried three apples. The sun was setting behind the hills.',
      },
    ),
  })
  await button(p, 'Process on Mac').tap()
  await expect(p.getByLabel('Mac voice')).toHaveValue('af_heart')
  await expect(p.getByRole('dialog')).toContainText('Kokoro 82M · BF16')
  await expect(p.getByLabel('Mac voice').locator('option')).toHaveCount(4)
  await expect(button(p, 'Prepare on Mac')).toBeVisible()
  await p.screenshot({ path: info.outputPath('mac.png') })
  const input = p.getByLabel('Code from Show Mac Code.command')
  if (await input.isVisible()) {
    const code = execFileSync(
      process.execPath,
      [
        'scripts/show-code.mjs',
        process.env.TEST_URL!.startsWith('https:') ? '4186' : new URL(process.env.TEST_URL!).port,
      ],
      { encoding: 'utf8' },
    ).match(/[0-9]{8}/)?.[0]
    if (!code) throw Error('Start the Mac helper before testing paired narration.')
    await input.fill(code)
  }
  const sent = p.waitForRequest(
    (req) => req.url().endsWith('/api/narration') && req.postDataJSON()?.action === 'start',
  )
  await button(p, 'Prepare on Mac').tap()
  const body = (await sent).postDataJSON()
  expect(Object.keys(body).sort()).toEqual(['action', 'box', 'id'])
  expect(Buffer.from(body.box, 'base64').includes(Buffer.from('boat was green'))).toBe(false)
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
  await button(p, 'Export MP3').tap()
  await (await download).saveAs(info.outputPath('native.mp3'))
  await button(p, 'Close').tap()
  await p.context().setOffline(false)
  await p.reload()
  await button(p, 'Process on Mac').tap()
  await expect(p.getByText('Paired on this device')).toBeVisible()
  await expect(input).toHaveCount(0)
  await p.getByLabel('Mac voice').selectOption('bf_emma')
  await button(p, 'Create with Mac').tap()
  await expect(p.locator('.voice-btn')).toContainText('Emma', { timeout: 60000 })
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  expect(await p.evaluate(() => navigator.mediaSession?.metadata?.title)).toBe('Audio')
  await button(p, 'Pause').tap()
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Audio options').tap()
  const files = p.locator('article.source-row')
  await expect(files).toHaveCount(2)
  for (const row of await files.all()) await expect(row).toContainText(/Mac · [0-9.]+ KB/)
  await expect(files.first()).toContainText('Emma')
  await expect(files.last()).toContainText('Heart')
  await p.screenshot({ path: info.outputPath('recordings.png') })
  const copy = p.waitForEvent('download')
  await files.last().getByRole('button', { name: 'Export MP3' }).tap()
  const { readFile } = await import('node:fs/promises')
  const original = await readFile(info.outputPath('native.mp3'))
  expect(original.equals(await readFile(await (await copy).path()))).toBe(true)
  await button(p, 'Play Heart recording').tap()
  await expect(p.locator('.voice-btn')).toContainText('Heart')
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Audio options').tap()
  await button(p, 'Play Emma recording').tap()
  await expect(p.locator('.voice-btn')).toContainText('Emma')
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Audio options').tap()
  await files.last().getByRole('button', { name: 'Delete' }).tap()
  await button(p, 'Cancel').tap()
  await expect(files).toHaveCount(2)
  await files.last().getByRole('button', { name: 'Delete' }).tap()
  await button(p, 'Confirm deletion').tap()
  await expect(files).toHaveCount(1)
  await expect(files).toContainText('Emma')
  await p.reload()
  await expect(p.locator('.voice-btn')).toContainText('Emma')
  await button(p, 'Play').tap()
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Pause').tap()
  await p.context().setOffline(false)
  await button(p, 'Process on Mac').tap()
  await button(p, 'Unpair').tap()
  await expect(input).toBeVisible()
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
  await p
    .locator('textarea')
    .fill(
      'The sun is rising over the lake. '.repeat(24) +
        Array.from({ length: 127 }, (_, n) => 'A bird is flying over lake ' + (n + 1) + '.').join(' '),
    )
  await button(p, 'Add to library').tap()
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  const ring = button(p, 'Show audio progress')
  await expect(ring).toBeVisible()
  await expect(p.locator('.prep-details')).toHaveCount(0)
  await ring.tap()
  const details = p.locator('.prep-details')
  await expect(details).toContainText(/Sentence (2[5-9]|[3-9]\d) of 151/, { timeout: 60000 })
  await expect(details).toContainText('On this device · Keep app open')
  await expect(details).not.toContainText('· 0%')
  await p.screenshot({ path: info.outputPath('progress.png') })
  await button(p, 'Minimize audio progress').tap()
  await button(p, 'Process on Mac').tap()
  await expect(button(p, 'Retry Mac connection')).toBeVisible()
  await button(p, 'Close').tap()
  const before = Number((await ring.getAttribute('title'))!.split(' ')[1])
  await p.reload()
  await expect(ring).toHaveAttribute('title', /Sentence /, { timeout: 60000 })
  const after = Number((await ring.getAttribute('title'))!.split(' ')[1])
  expect(after).toBeGreaterThanOrEqual(before)
  console.log('Offline resume', before, after)
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  await button(p, 'Pause').tap()
  if (process.env.TEST_URL?.startsWith('https:') && info.project.name === 'webkit') {
    await button(p, 'Process on Mac').tap()
    await expect(button(p, 'Retry Mac connection')).toBeVisible()
    await p.context().setOffline(false)
    if (await button(p, 'Retry Mac connection').isVisible())
      await button(p, 'Retry Mac connection')
        .tap()
        .catch(() => {})
    const code = execFileSync(
      process.execPath,
      [
        'scripts/show-code.mjs',
        process.env.TEST_URL!.startsWith('https:') ? '4186' : new URL(process.env.TEST_URL!).port,
      ],
      { encoding: 'utf8' },
    ).match(/[0-9]{8}/)?.[0]
    if (!code) throw Error('Missing pairing code')
    await p.getByLabel('Code from Show Mac Code.command').fill(code)
    await button(p, 'Switch to Mac').tap()
    await p.waitForFunction(() => !!localStorage.getItem('macRecording'))
    await p.context().setOffline(true)
    await p.reload()
    await expect(ring).toHaveAttribute('title', /Waiting for Mac/)
    await p.context().setOffline(false)
    await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 150000 })
    await button(p, 'Process on Mac').tap()
    await button(p, 'Unpair').tap()
    await expect(p.getByLabel('Code from Show Mac Code.command')).toBeVisible()
    console.log('Phone-to-Mac switch, offline reload and recording retrieval passed')
    return
  }
  await ring.tap()
  await button(p, 'Cancel preparation').tap()
  await expect(p.locator('.prep')).toHaveCount(0)
  await p.reload()
  await expect(button(p, 'Play')).toBeVisible()
  await expect(p.locator('.prep')).toHaveCount(0)
})

test('a resumed local recording includes the old audio, new ending and a single playable MP3', async ({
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
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p
    .locator('textarea')
    .fill('Read the map. '.repeat(24) + 'We reached the far side of the river. The trip is over.')
  await button(p, 'Add to library').tap()
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  const ring = button(p, 'Show audio progress')
  await expect(ring).toHaveAttribute('title', /Sentence 25 of 26/, { timeout: 60000 })
  await p.reload()
  await expect(ring).toHaveAttribute('title', /Sentence 2[56] of 26/)
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 60000 })
  await p.reload()
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2 of 26')
  await p.locator('.sentence').nth(23).tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 25 of 26')
  await expect(p.locator('.status-line')).toContainText('Sentence 26 of 26')
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Audio options').tap()
  const download = p.waitForEvent('download')
  await button(p, 'Export MP3').tap()
  await (await download).saveAs(info.outputPath('resumed.mp3'))
})
