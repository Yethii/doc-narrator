import { test, expect } from '@playwright/test'
import { button, ready } from './steps'
test('small phone, offline resume and private text retention', async ({ page: p }, info) => {
  await p.setViewportSize({ width: 320, height: 640 })
  const outside: string[] = []
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (
      p.url() !== 'about:blank' &&
      /^https?:/.test(r.url()) &&
      new URL(r.url()).origin !== new URL(p.url()).origin
    )
      outside.push(new URL(r.url()).hostname)
  })
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  const width = () => p.evaluate(() => document.documentElement.scrollWidth)
  expect(await width()).toBe(320)
  await p.screenshot({ path: info.outputPath('small-library.png') })
  await button(p, 'Add document').tap()
  const title = 'Aurora ' + 'a'.repeat(92)
  await p.locator('input[type=file]').setInputFiles({
    name: title + '.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(
      '# Polaris\n\n' +
        Array.from(
          { length: 100 },
          (_, n) => 'Navigation checkpoint ' + n + '. The northern sky is bright.',
        ).join('\n\n'),
    ),
  })
  await expect(p.locator('article.prose')).toContainText('Navigation checkpoint 99')
  await p.screenshot({ path: info.outputPath('small-reader.png') })
  expect(await width()).toBe(320)
  await button(p, 'Next sentence').tap()
  await button(p, 'Bookmark sentence').tap()
  await p.getByRole('textbox').fill('Only on device')
  await button(p, 'Save bookmark').tap()
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await p.reload()
  await button(p, 'Edit bookmark').tap()
  await expect(p.getByRole('textbox')).toHaveValue('Only on device')
  await button(p, 'Close').tap()
  await p.locator('.back').tap()
  await p.getByPlaceholder('Search documents').fill('Only on device')
  await expect(p.locator('.doc-row')).toHaveCount(1)
  expect(await width()).toBe(320)
  expect(outside).toEqual([])
  expect(errors).toEqual([])
})
