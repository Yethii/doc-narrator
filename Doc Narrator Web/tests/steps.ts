import { expect, type Page } from '@playwright/test'
export function button(p: Page, name: string) {
  return p.getByRole('button', { name, exact: true })
}
export async function ready(p: Page) {
  p.on('pageerror', (e) => console.log('Page error', e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('Console error', m.text().slice(0, 200))
  })
  await p.goto('/')
  await expect(p.locator('.connection')).toHaveText('Offline ready', { timeout: 90000 })
  await p.evaluate(() => document.fonts.ready)
}
export async function nav(p: Page, name: string) {
  if (await button(p, 'Open menu').isVisible()) await button(p, 'Open menu').click()
  await p.locator('aside').getByRole('button', { name, exact: true }).click()
}
