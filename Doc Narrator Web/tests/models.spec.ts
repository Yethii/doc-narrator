import { test, expect } from '@playwright/test'
import { ready, nav, button } from './steps'

test('actual local models, fresh offline reload, MP3, chat and summary', async ({
  page: p,
  baseURL,
}, info) => {
  test.setTimeout(360000)
  const external = new Set<string>()
  p.on('request', (r) => {
    const url = new URL(r.url())
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(baseURL!).origin)
      external.add(url.host)
  })
  p.on('console', (m) => {
    if (m.type() === 'warning') console.log(m.text().slice(0, 140))
  })
  await ready(p)
  await nav(p, 'Offline models')
  for (const [i, model] of ['Kokoro 82M', 'Qwen3 0.6B'].entries()) {
    await button(p, 'Install ' + model).tap()
    await expect(p.locator('.check').nth(i).or(p.locator('.error'))).toBeVisible({ timeout: 95000 })
    await expect(p.locator('.error')).toHaveCount(0)
    console.log(model, 'installed')
  }
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.getByPlaceholder('Untitled document').fill('Canal log')
  await p.locator('textarea').fill('The boat was green. It carried three apples.')
  await button(p, 'Add to library').tap()
  await p.evaluate(() => {
    const starts: string[] = []
    Object.assign(window, { starts })
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      starts.push(this.src)
      return play.call(this)
    }
  })
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2', { timeout: 45000 })
  await expect(button(p, 'Play')).toBeVisible()
  expect(await p.evaluate(() => (window as Window & { starts?: string[] }).starts)).toHaveLength(1)
  await button(p, 'Previous sentence').tap()
  console.log('Two live sentences played offline')
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.toast')).toContainText('Audio saved', { timeout: 75000 })
  await p.reload()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio')
  await button(p, 'Play').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Voice and saved audio').tap()
  const download = p.waitForEvent('download')
  await button(p, 'Save MP3').tap()
  const file = await download
  await file.saveAs(info.outputPath('canal.mp3'))
  await button(p, 'Close').tap()
  console.log('Completed offline MP3 and playback')
  await button(p, 'Ask document').tap()
  for (const [i, q] of ['What color was the boat?', 'What did it carry?', ''].entries()) {
    if (q) {
      await p.getByLabel('Question', { exact: true }).fill(q)
      await button(p, 'Ask question').tap()
    } else {
      await button(p, 'Summary').tap()
      await button(p, 'Summarize').tap()
    }
    await expect(p.locator('.answer').nth(i).or(p.locator('.error'))).toBeVisible({ timeout: 75000 })
    await expect(p.locator('.error')).toHaveCount(0)
    const answer = await p.locator('.answer p').first().innerText()
    console.log('Qwen generated:', answer.slice(0, 260))
    if (i === 0) expect(answer.toLowerCase()).toContain('green')
    if (i === 1) expect(answer.toLowerCase()).toContain('apple')
  }
  await p.reload()
  await button(p, 'Ask document').tap()
  await expect(p.locator('.answer')).toHaveCount(3)
  await button(p, 'Open as reading').first().tap()
  await expect(p.locator('article h1')).toContainText('Document summary')
  expect([...external]).toEqual([])
})
