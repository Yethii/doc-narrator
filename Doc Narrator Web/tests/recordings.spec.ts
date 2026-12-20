import { expect, test, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, rename, symlink } from 'node:fs/promises'
import { resolve } from 'node:path'
import { button, nav } from './steps'

async function trackSizes(p: Page) {
  return p.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          const tracks = req.result.transaction('tracks').objectStore('tracks').getAll()
          tracks.onsuccess = () =>
            done(tracks.result.map((item) => item.data.byteLength).sort((a, b) => a - b))
        }
      }),
  )
}

test('recording library upgrades an existing MP3, switches while playing and removes individual files offline', async ({
  page: p,
}, info) => {
  test.skip(!process.env.PREVIOUS_BUILD, 'Requires the archived single-recording release')
  test.setTimeout(220000)
  const dir = info.outputPath('versions')
  await mkdir(dir, { recursive: true })
  const root = resolve(dir, 'active')
  await symlink(resolve(process.env.PREVIOUS_BUILD!), root)
  const server = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, WEB_ROOT: root, PORT: '0', NARRATOR_ORIGIN: '' },
  })
  try {
    const [line] = await once(server.stdout, 'data')
    const origin = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    if (!origin) throw Error('No local host')
    await p.goto(origin)
    await expect(p.locator('.connection')).toHaveText('Offline ready', { timeout: 60000 })
    await nav(p, 'Offline models')
    await button(p, 'Install Kokoro 82M').tap()
    await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
    await button(p, 'Close').tap()
    await button(p, 'Add document').tap()
    await button(p, 'Paste text').tap()
    await p.getByPlaceholder('Untitled document').fill('River crossing')
    await p
      .locator('textarea')
      .fill(
        'The rain had stopped and the river was slowly falling. Halfway across the bridge the morning light spread over the valley and the rolling hills beyond it. The children walked all the way home.',
      )
    await button(p, 'Add to library').tap()
    await button(p, 'Prepare audio').tap()
    await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
    await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
    const [initial] = await trackSizes(p)
    expect(initial).toBeGreaterThan(10000)
    await button(p, 'Audio options').tap()
    const legacy = p.waitForEvent('download')
    await button(p, 'Save MP3').tap()
    const old = await readFile(await (await legacy).path())
    await button(p, 'Close').tap()
    await symlink(resolve('dist'), resolve(dir, 'new'))
    await rename(resolve(dir, 'new'), root)
    await p.reload()
    await button(p, 'Update and reopen').tap()
    const release = JSON.parse(await readFile('dist/release.json', 'utf8'))
    await expect(p.locator('html')).toHaveAttribute('data-build', release.version)
    await p.context().setOffline(true)
    await p.reload()
    await button(p, 'Audio options').tap()
    const files = p.locator('article.source-row')
    await expect(files).toHaveCount(1)
    await expect(files).toContainText('Earlier recording')
    const exported = p.waitForEvent('download')
    await button(p, 'Export MP3').tap()
    expect(old.equals(await readFile(await (await exported).path()))).toBe(true)
    await button(p, 'New recording').tap()
    await p.getByRole('button', { name: /Michael/ }).tap()
    await button(p, 'Add recording on this device').tap()
    await expect(p.locator('.voice-btn')).toContainText('Michael', { timeout: 90000 })
    await p.reload()
    await button(p, 'Audio options').tap()
    await expect(files).toHaveCount(2)
    const bytes = await trackSizes(p)
    expect(bytes).toHaveLength(2)
    expect(bytes).toContain(initial)
    await expect(files.first()).toContainText('This device')
    await expect(files.first()).toContainText(
      (bytes.find((n) => n !== initial)! / 1000).toFixed(1).replace(/\.0$/, '') + ' KB',
    )
    await p.screenshot({ path: info.outputPath('offline-recordings.png') })
    await button(p, 'Play Michael recording').tap()
    await button(p, 'Next sentence').tap()
    await expect(p.locator('.status-line')).toContainText('Sentence 2')
    await button(p, 'Audio options').tap()
    await button(p, 'Play Heart recording').tap()
    await expect(p.locator('.voice-btn')).toContainText('Heart')
    await expect(p.locator('.status-line')).toContainText('Sentence 2')
    await expect(button(p, 'Pause')).toBeVisible()
    await button(p, 'Audio options').tap()
    await p.getByLabel('Live voice').selectOption('af_heart')
    await button(p, 'Play live').tap()
    await expect(p.locator('.voice-btn')).toContainText('Live')
    await expect(p.locator('.status-line')).toContainText('Sentence 2', { timeout: 50000 })
    await expect(button(p, 'Pause')).toBeVisible()
    await button(p, 'Audio options').tap()
    await button(p, 'Play Michael recording').tap()
    await expect(p.locator('.status-line')).toContainText('Sentence 2')
    await button(p, 'Audio options').tap()
    await files.first().getByRole('button', { name: 'Delete' }).tap()
    await button(p, 'Confirm deletion').tap()
    await expect(files).toHaveCount(1)
    await expect(files).toContainText('Heart')
    expect(await trackSizes(p)).toEqual([initial])
    await button(p, 'Close').tap()
    await expect(button(p, 'Play')).toBeVisible()
    await p.reload()
    await expect(p.locator('.voice-btn')).toContainText('Heart')
    await button(p, 'Audio options').tap()
    await button(p, 'Play live').tap()
    await expect(p.locator('.voice-btn')).toContainText('Live')
    await p.reload()
    await expect(p.locator('.voice-btn')).toContainText('Live')
    await p.locator('.back').tap()
    await nav(p, 'Saved audio')
    await button(p, 'More options for River crossing').tap()
    await expect(p.getByRole('dialog')).toContainText('Saved audio')
    await button(p, 'Audio options').tap()
    await expect(files).toHaveCount(1)
    await button(p, 'Delete').tap()
    await button(p, 'Confirm deletion').tap()
    await expect(files).toHaveCount(0)
    expect(await trackSizes(p)).toEqual([])
    await button(p, 'Close').tap()
    await nav(p, 'Library')
    await expect(button(p, 'More options for River crossing')).toBeVisible()
  } finally {
    server.kill()
  }
})
