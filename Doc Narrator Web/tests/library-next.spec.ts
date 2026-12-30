import { expect, test, type Page } from '@playwright/test'
import { button, nav, ready } from './steps'

async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.locator('.library').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
}

test('offline library resumes a real sample from the saved sentence', async ({ page }) => {
  await ready(page)
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(page.locator('.feature h2')).toHaveText('The Quiet Coast')
  await page.context().setOffline(true)
  await page.reload()
  await button(page, 'Play now').tap()
  const current = page.locator('.sentence[data-current=true]')
  await expect(current).toHaveAttribute('data-index', '1')
  await button(page, 'Pause').tap()
  await button(page, 'Next sentence').tap()
  await expect(current).toHaveAttribute('data-index', '2')
  await page.locator('.back').tap()
  await expect(page.locator('.feature')).toContainText('Continue listening')
  await expect(page.locator('.resume-progress')).toHaveText(/^[1-9]\d?%$/)
  await button(page, 'Close player').tap()
  await page.reload()
  await button(page, 'Resume').tap()
  await expect(current).toHaveAttribute('data-index', '2')
  await button(page, 'Pause').tap()
  await page.locator('.back').tap()
  await button(page, 'Open reader').tap()
  await expect(current).toHaveAttribute('data-index', '2')
})

test('filters intersect with search and distinguish saved audio from imported files', async ({
  page,
}) => {
  await ready(page)
  await page.context().setOffline(true)
  await button(page, 'Add document').tap()
  await page.locator('input[type=file]').setInputFiles([
    {
      name: 'Field report.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Cranes crossed the estuary.'),
    },
    {
      name: 'Archive.dat',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from([0, 1, 2, 3]),
    },
  ])
  const rows = page.locator('.doc-row')
  const format = page.getByLabel('Filter by format')
  await expect(rows).toHaveCount(6)
  await button(page, 'Unfinished').tap()
  await expect(rows).toHaveCount(5)
  await expect(page.locator('.feature')).toHaveCount(0)
  await button(page, 'Downloaded').tap()
  await expect(rows).toHaveCount(4)
  await format.selectOption('Markdown')
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('How to Keep a Field Notebook')
  await page.getByLabel('Search documents').fill('estuary')
  await expect(rows).toHaveCount(0)
  await button(page, 'Clear filters').tap()
  await expect(rows).toHaveCount(1)
  await expect(rows).toContainText('Field report')
  await button(page, 'Clear search').tap()
  await format.selectOption('File')
  await expect(rows).toContainText('Copy only')
  await rows.locator('.doc-open').tap()
  await expect(page.getByRole('dialog')).toContainText('Save a copy')
  await button(page, 'Close').tap()
  await button(page, 'All').tap()
  await expect(rows).toHaveCount(6)
  await expect(page.locator('.feature')).toBeVisible()
})

test('compact views preserve layout, artwork, sort order, favorites and theme', async ({
  page,
}, info) => {
  await ready(page)
  await page.screenshot({
    path: info.outputPath('library.png'),
    fullPage: true,
  })
  await fits(page)
  const covers = page.locator('.doc-row .jacket')
  await expect(covers).toHaveCount(4)
  expect(await covers.evaluateAll((items) => new Set(items.map((el) => el.className)).size)).toBe(4)
  const garden = page.locator('.doc-row').filter({ hasText: 'A Garden After Dark' })
  const ink = await garden.locator('.jacket').getAttribute('class')
  await button(page, 'Grid view').tap()
  await page.getByLabel('Sort documents').selectOption('title')
  await expect(page.locator('.cards strong').first()).toHaveText('A Garden After Dark')
  await button(page, 'Favorite A Garden After Dark').tap()
  await expect(button(page, 'Unfavorite A Garden After Dark')).toBeVisible()
  await nav(page, 'Favorites')
  await expect(page.locator('.doc-row')).toHaveCount(1)
  await expect(garden).toBeVisible()
  await page.reload()
  await expect(page.locator('.cards strong').first()).toHaveText('A Garden After Dark')
  await expect(garden.locator('.jacket')).toHaveClass(ink!)
  await expect(button(page, 'Unfavorite A Garden After Dark')).toBeVisible()
  await page.screenshot({ path: info.outputPath('grid.png'), fullPage: true })
  await nav(page, 'Settings')
  await button(page, 'Sepia').tap()
  await button(page, 'Close').tap()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'Sepia')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.getByLabel('Filter by format').selectOption('Markdown')
  await fits(page)
  await button(page, 'All').tap()
  await button(page, 'List view').tap()
  await button(page, 'More options for A Garden After Dark').tap()
  await button(page, 'Rename').tap()
  await page.getByLabel('Title', { exact: true }).fill('Unbroken'.repeat(15))
  await button(page, 'Save title').tap()
  await expect(page.locator('.rows strong').last()).toHaveText('Unbroken'.repeat(15))
  await fits(page)
  await page.screenshot({
    path: info.outputPath('narrow.png'),
    fullPage: true,
  })
})

test('finishing a sample removes it from Unfinished and keeps it available to replay', async ({
  page,
}) => {
  await ready(page)
  await button(page, 'Open reader').tap()
  await page.locator('.sentence').last().tap()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(button(page, 'Play')).toBeVisible()
  await page.locator('.back').tap()
  await expect(button(page, 'Play again')).toBeVisible()
  await button(page, 'Unfinished').tap()
  await expect(page.locator('.doc-row')).toHaveCount(3)
  await expect(page.locator('.doc-row').filter({ hasText: 'The Quiet Coast' })).toHaveCount(0)
  await button(page, 'All').tap()
  await button(page, 'Play again').tap()
  await expect(page.locator('.sentence[data-current=true]')).toHaveAttribute('data-index', '0')
  await button(page, 'Pause').tap()
})

test('active document separates its cover, title and metadata on iPad', async ({ page }) => {
  await page.setViewportSize({ width: 1194, height: 834 })
  await ready(page)
  await button(page, 'Play now').tap()
  await expect(button(page, 'Pause')).toBeVisible()
  await page.locator('.back').tap()
  const active = page
    .locator('.doc-row')
    .filter({ has: page.locator('.doc-info strong svg') })
    .first()
  await expect(active).toBeVisible()
  for (const [width, height] of [
    [1194, 834],
    [834, 1194],
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    for (const grid of [false, true]) {
      await button(page, grid ? 'Grid view' : 'List view').tap()
      const layout = await active.evaluate((row) => {
        const rect = (sel: string) => row.querySelector(sel)!.getBoundingClientRect()
        const cover = rect('.jacket'),
          title = rect('.doc-info strong'),
          meta = rect('.doc-info .meta'),
          open = rect('.doc-open')
        return {
          gapX: title.left - cover.right,
          gapY: title.top - cover.bottom,
          width: title.width,
          open: open.width,
          meta: meta.top - title.bottom,
          inside: meta.bottom <= open.bottom + 1,
        }
      })
      expect(layout, JSON.stringify({ grid, width, layout })).toMatchObject({ inside: true })
      expect(grid ? layout.gapY : layout.gapX).toBeGreaterThanOrEqual(8)
      expect(layout.width).toBeGreaterThan(90)
      expect(layout.meta).toBeGreaterThanOrEqual(0)
      if (grid) expect(layout.width).toBeGreaterThanOrEqual(layout.open - 1)
    }
  }
})
