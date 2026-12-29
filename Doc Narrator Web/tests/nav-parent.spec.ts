import { test, expect, type Page } from '@playwright/test'
import { nav } from './steps'

import { button, ready } from './steps'

async function openFind(p: Page) {
  await button(p, 'Find in document').tap()
  const dialog = p.getByRole('dialog', { name: 'Find in document' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('textbox')).toBeFocused()
  return dialog
}

async function paste(p: Page, body: string) {
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.getByPlaceholder('Untitled document').fill('Field observations')
  await p.locator('textarea').fill(body)
  await button(p, 'Add to library').tap()
  await expect(p.locator('.prose')).toBeVisible()
}

test('live Kokoro jump and return while offline', async ({ page: p }) => {
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await paste(
    p,
    'The curious little boat was quietly floating among the islands as the sun began to set over the ocean. The river was very still. A lighthouse was visible in the distance from the windows of the little cabin.',
  )
  await button(p, 'Play').tap()
  const audio = p.locator('body > audio')
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime), { timeout: 50000 })
    .toBeGreaterThan(0)
  const dialog = await openFind(p)
  await dialog.getByRole('textbox').fill('lighthouse')
  await dialog.getByRole('textbox').press('Enter')
  await expect(p.locator('.sentence[data-current=true]')).toContainText('lighthouse')
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => !a.paused && a.currentTime > 0), {
      timeout: 30000,
    })
    .toBe(true)
  await button(p, 'Return to sentence 1').tap()
  await expect(p.locator('.sentence[data-current=true]')).toContainText('curious')
  await expect
    .poll(() => audio.evaluate((a: HTMLAudioElement) => !a.paused && a.currentTime > 0), {
      timeout: 30000,
    })
    .toBe(true)
})
