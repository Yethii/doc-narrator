import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile, writeFile, symlink, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { button } from './steps'

test('automatic update prompts, deferral, interrupted install and approved offline upgrade', async ({
  page: p,
}, info) => {
  // Serve a separate offline release to avoid changing the user's active host.
  const root = info.outputPath('host')
  await mkdir(root, { recursive: true })
  const file = (path: string) => resolve(root, path)
  for (const dir of ['assets', 'art', 'pdf', 'listen']) await symlink(resolve('dist', dir), file(dir))
  const release = JSON.parse(await readFile('dist/release.json', 'utf8'))
  const page = await readFile('dist/index.html', 'utf8')
  for (const path of [...Object.keys(release.files), '/sw.js']) {
    if (path.slice(1).includes('/') || path === '/index.html') continue
    const name = decodeURI(path.slice(1))
    await symlink(resolve('dist', name), file(name))
  }
  const version = '0123456789abcdef'
  const initial = page.replace(release.version, version)
  const old = {
    version,
    files: { ...release.files, '/index.html': createHash('sha256').update(initial).digest('hex') },
  }
  await writeFile(file('index.html'), initial)
  await writeFile(file('release.json'), JSON.stringify(old))
  const server = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, WEB_ROOT: root, PORT: '0', NARRATOR_ORIGIN: '' },
  })
  try {
    const [started] = await once(server.stdout, 'data')
    const origin = String(started).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
    if (!origin) throw Error('Missing test host')
    await p.goto(origin)
    await expect(p.locator('.connection')).toHaveText('Offline ready')
    // A playing sample must never lock the manual approval button.
    await button(p, 'Play now').tap()
    await expect(button(p, 'Pause')).toBeVisible()
    await button(p, 'Reading settings').tap()
    await writeFile(file('release.json'), JSON.stringify(release))
    await button(p, 'Check for updates').tap()
    await expect(button(p, 'Update and reopen')).toBeEnabled()
    await writeFile(file('index.html'), page)
    await button(p, 'Update and reopen').tap()
    await expect(p.locator('html')).toHaveAttribute('data-build', release.version)
    await p.locator('.back').tap()
    await button(p, 'Add document').tap()
    await button(p, 'Paste text').tap()
    await p.locator('textarea').fill('Keep this note through the update.')
    await button(p, 'Add to library').tap()
    await expect(p.locator('article h1')).toBeVisible()
    // Publish the manifest before the new page arrives to simulate an incomplete transfer.
    await writeFile(file('release.json'), JSON.stringify(old))
    await p.reload()
    await button(p, 'Later').tap()
    await p.reload()
    await expect(p.locator('html')).toHaveAttribute('data-build', release.version)
    await button(p, 'Update and reopen').tap()
    await expect(p.locator('.update-banner')).toContainText('Update incomplete')
    await p.context().setOffline(true)
    await p.reload()
    await expect(p.locator('html')).toHaveAttribute('data-build', release.version)
    await expect(p.locator('article h1')).toContainText('Keep this note')
    await writeFile(file('index.html'), initial)
    await p.context().setOffline(false)
    await button(p, 'Update and reopen').tap()
    await expect(p.locator('html')).toHaveAttribute('data-build', version)
    await p.context().setOffline(true)
    await p.reload()
    await expect(p.locator('html')).toHaveAttribute('data-build', version)
    await expect(p.locator('article h1')).toContainText('Keep this note')
  } finally {
    server.kill()
  }
})
