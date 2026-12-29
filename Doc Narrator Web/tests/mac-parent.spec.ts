import { expect, test, type Page } from '@playwright/test'
import { button, ready } from './steps'
import { execFileSync } from 'node:child_process'
async function paste(p: Page, text: string) {
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.getByPlaceholder('Untitled document').fill('Study notes')
  await p.locator('textarea').fill(text)
  await button(p, 'Add to library').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 1')
}
async function dictionary(p: Page) {
  await button(p, 'Pronunciation dictionary').tap()
  await expect(p.getByRole('dialog', { name: 'Pronunciations' })).toBeVisible()
}
async function add(p: Page, term: string, spoken: string) {
  await p.getByLabel('Written term').fill(term)
  await p.getByLabel('Say as').fill(spoken)
  await button(p, 'Add pronunciation').tap()
  await expect(button(p, 'Edit ' + term)).toBeVisible()
}
test('Mac Kokoro speaks expanded text, retains original and replays offline', async ({ page: p }) => {
  test.skip(
    process.platform !== 'darwin' || !process.env.TEST_URL?.startsWith('http://127.0.0.1:'),
    'Requires an isolated local Mac test server',
  )
  test.setTimeout(180000)
  await ready(p)
  await paste(p, 'Zed. Another sentence.')
  await p.locator('.voice-btn').tap()
  await dictionary(p)
  await add(
    p,
    'Zed',
    'The little boat was floating on the lake under the light of the stars and a distant lighthouse',
  )
  await button(p, 'Close').tap()
  await button(p, 'Close').tap()
  await button(p, 'Process on Mac').tap()
  const input = p.getByLabel('Code from Show Mac Code.command')
  {
    await expect(input).toBeVisible()
    const code = execFileSync(
      process.execPath,
      ['scripts/show-code.mjs', new URL(process.env.TEST_URL!).port],
      { encoding: 'utf8' },
    ).match(/[0-9]{8}/)?.[0]
    if (!code) throw Error('No pairing code')
    await input.fill(code)
  }
  const sent = p.waitForRequest(
    (r) => r.url().endsWith('/api/narration') && r.postDataJSON()?.action === 'start',
  )
  await button(p, 'Prepare on Mac').tap()
  const data = (await sent).postDataJSON()
  expect(Object.keys(data).sort()).toEqual(['action', 'box', 'id'])
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 100000 })
  await p.context().setOffline(true)
  await p.reload()
  await expect(p.locator('.prose')).toContainText('Zed.')
  await button(p, 'Play').tap()
  const audio = p.locator('body > audio')
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.duration)).toBeGreaterThan(4)
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  console.log('Recorded duration', await audio.evaluate((a: HTMLAudioElement) => a.duration))
})
