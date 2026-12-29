import { test, expect } from '@playwright/test'
import { button, ready } from './steps'
test('offline reader rotation and exit', async ({ page: p }, info) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Play now').tap()
  await button(p, 'Listening mode').tap()
  const mode = p.locator('dialog.listening')
  await expect(mode.locator('.listening-current')).toContainText('It was half past five')
  await mode.getByRole('button', { name: 'Pause', exact: true }).tap()
  await p.screenshot({ path: info.outputPath('mode.png') })
  await p.setViewportSize({ width: 740, height: 340 })
  await p.screenshot({ path: info.outputPath('rotate.png') })
  await expect(mode.getByRole('button', { name: 'Play', exact: true })).toBeInViewport()
  await expect(button(p, 'Exit listening mode')).toBeInViewport()
  await button(p, 'Exit listening mode').tap()
  await expect(p.locator('.sentence[data-current=true]')).toContainText('It was half past five')
})
