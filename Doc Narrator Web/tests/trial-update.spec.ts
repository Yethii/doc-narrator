import { test, expect } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { symlink, rename, mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { button } from './steps'
test('upgrade from the working fallback and roll back with a saved note', async ({ page: p }, info) => {
  test.skip(!process.env.FALLBACK_BUILD, 'Requires the archived working build')
  const dir = info.outputPath('versions')
  await mkdir(dir, { recursive: true })
  const active = resolve(dir, 'active')
  await symlink(resolve(process.env.FALLBACK_BUILD!), active)
  const server = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, PORT: '0', WEB_ROOT: active, NARRATOR_ORIGIN: '' },
  })
  try {
    const [line] = await once(server.stdout, 'data')
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)![0]
    await p.goto(url)
    await expect(p.locator('.connection')).toHaveText('Offline ready', { timeout: 90000 })
    await expect(p.locator('html')).toHaveAttribute('data-build', 'd4ec4e75c2921998')
    await button(p, 'Add document').tap()
    await button(p, 'Paste text').tap()
    await p.locator('textarea').fill('Polaris at midnight. The sky is clear.')
    await button(p, 'Add to library').tap()
    await expect(p.locator('.prose')).toContainText('Polaris')
    for (const target of [resolve('dist'), resolve(process.env.FALLBACK_BUILD!)]) {
      const version = JSON.parse(await readFile(resolve(target, 'release.json'), 'utf8')).version
      await symlink(target, active + '.next')
      await rename(active + '.next', active)
      await p.reload()
      await button(p, 'Update and reopen').tap({ timeout: 30000 })
      await expect(p.locator('html')).toHaveAttribute('data-build', version, { timeout: 90000 })
      await p.context().setOffline(true)
      await p.reload()
      await expect(p.locator('.prose')).toContainText('Polaris')
      await expect(button(p, 'Listening mode')).toHaveCount(target === resolve('dist') ? 1 : 0)
      await p.context().setOffline(false)
    }
  } finally {
    server.kill()
  }
})
