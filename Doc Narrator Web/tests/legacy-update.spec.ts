import { expect, test } from '@playwright/test'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { button, nav } from './steps'

test('recover blocked b0629c33, keep draft and pair from Settings', async ({ page: p }, info) => {
  test.skip(
    !process.env.LEGACY_ROOT,
    'Requires an archived b0629c33 production build and local Mac helper',
  )
  test.setTimeout(210000)
  const dir = info.outputPath('versions')
  await mkdir(dir, { recursive: true })
  const root = resolve(dir, 'active')
  const target = resolve(process.env.NEW_ROOT || 'dist')
  const release = JSON.parse(await readFile(resolve(target, 'release.json'), 'utf8'))
  await symlink(resolve(process.env.LEGACY_ROOT!), root)
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = String((reservation.address() as { port: number }).port)
  await new Promise<void>((done) => reservation.close(() => done()))
  const server = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, WEB_ROOT: root, PORT: port, NARRATOR_ORIGIN: '' },
  })
  try {
    await once(server.stdout, 'data')
    const origin = 'http://127.0.0.1:' + port
    await p.goto(origin)
    await expect(p.locator('.connection')).toHaveText('Offline ready', { timeout: 90000 })
    await expect(p.locator('html')).toHaveAttribute('data-build', 'b0629c338c2c8763')
    await nav(p, 'Offline models')
    await button(p, 'Install Kokoro 82M').tap()
    await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
    await button(p, 'Close').tap()
    await button(p, 'Add document').tap()
    await button(p, 'Paste text').tap()
    await p
      .locator('textarea')
      .fill(
        Array.from(
          { length: 300 },
          (_, n) => 'The boat reached the island on day ' + (n + 1) + '.',
        ).join(' '),
      )
    await button(p, 'Add to library').tap()
    await button(p, 'Prepare audio').tap()
    await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
    const ring = button(p, 'Show audio progress')
    await expect(ring).toHaveAttribute('title', /Sentence [3-9]\d* of /, { timeout: 60000 })
    const before = Number((await ring.getAttribute('title'))!.split(' ')[1])
    await symlink(target, resolve(dir, 'new'))
    await rename(resolve(dir, 'new'), root)
    await button(p, 'Reading settings').tap()
    await button(p, 'Check for updates').tap()
    await expect(button(p, 'Update and reopen')).toBeDisabled()
    await expect(p.getByText('Pause playback and finish preparing audio first.')).toBeVisible()
    console.log('Reproduced disabled update during preparation at', before)
    await p.reload()
    // The first ordinary launch registers the new worker. No forced activation by the test.
    await expect(p.locator('.reader')).toBeVisible()
    await p.waitForTimeout(3000)
    await p.reload()
    await expect(p.getByRole('heading', { name: 'Update available' })).toBeVisible()
    await button(p, 'Later').tap()
    await expect(p.locator('html')).toHaveAttribute('data-build', 'b0629c338c2c8763')
    await p.goto(origin + '/' + new URL(p.url()).hash)
    await button(p, 'Update and reopen').tap()
    await expect(p.locator('html')).toHaveAttribute('data-build', release.version)
    await expect(p.locator('article h1')).toContainText('The boat reached')
    await expect(ring).toHaveAttribute('title', /Sentence /)
    const after = Number((await ring.getAttribute('title'))!.split(' ')[1])
    expect(after).toBeGreaterThanOrEqual(before)
    console.log('Resumed draft at', after, 'on', release.version)
    await button(p, 'Reading settings').tap()
    const entry = p.getByLabel('Code from Show Mac Code.command')
    await entry.tap()
    await entry.fill('0000 0000')
    await button(p, 'Pair with Mac').tap()
    await expect(p.getByRole('alert')).toContainText('fresh one-time code')
    const code = execFileSync(process.execPath, ['scripts/show-code.mjs', port], {
      encoding: 'utf8',
    }).match(/[0-9]{8}/)?.[0]
    if (!code) throw Error('Pairing helper unavailable')
    await entry.clear()
    await entry.pressSequentially(code)
    await button(p, 'Pair with Mac').tap()
    await expect(p.getByText('Paired on this device')).toBeVisible()
    // Verify that future approvals in Settings work while the same draft is active.
    const next = resolve(dir, 'next')
    await mkdir(next)
    const version = 'f010123456789abc'
    const index = (await readFile(resolve(target, 'index.html'), 'utf8')).replace(
      release.version,
      version,
    )
    const files = { ...release.files, '/index.html': createHash('sha256').update(index).digest('hex') }
    await writeFile(resolve(next, 'index.html'), index)
    await writeFile(resolve(next, 'release.json'), JSON.stringify({ version, files }))
    for (const name of ['sw.js', 'assets', 'art', 'pdf', 'listen', 'models']) {
      await symlink(resolve(target, name), resolve(next, name))
    }
    await symlink(next, resolve(dir, 'new'))
    await rename(resolve(dir, 'new'), root)
    await button(p, 'Check for updates').tap()
    await expect(button(p, 'Update and reopen')).toBeEnabled()
    await expect(p.locator('.prep')).toBeAttached()
    await button(p, 'Update and reopen').tap()
    await expect(p.locator('html')).toHaveAttribute('data-build', version)
    await expect(ring).toHaveAttribute('title', /Sentence /)
    expect(Number((await ring.getAttribute('title'))!.split(' ')[1])).toBeGreaterThanOrEqual(after)
    await ring.tap()
    await button(p, 'Cancel preparation').tap()
    await expect(p.locator('.prep')).toHaveCount(0)
    await p.reload()
    await button(p, 'Process on Mac').tap()
    await expect(p.getByText('Paired on this device')).toBeVisible()
    await button(p, 'Unpair').tap()
    await expect(entry).toBeEditable()
  } finally {
    server.kill()
  }
})
