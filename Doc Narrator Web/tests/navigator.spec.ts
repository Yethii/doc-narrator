import { test, expect, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { strToU8, zipSync } from 'fflate'
import { button, ready } from './steps'

async function offline(p: Page) {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await expect(button(p, 'Add document')).toBeVisible()
}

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

test('offline outline, contextual literal search, keyboard and return on a narrow phone', async ({
  page: p,
}, info) => {
  await p.setViewportSize({ width: 320, height: 640 })
  await offline(p)
  await paste(
    p,
    '# Inlet\n\nA quiet beginning.\n\n## Cliffs. Above the bay.\n\nThe blue boat reached [A+B].\n\n## Shore\n\nA blue boat returned home.',
  )
  const current = p.locator('.sentence[data-current=true]')
  const dialog = await openFind(p)
  await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(dialog.locator('.passage-row')).toHaveCount(3)
  await expect(dialog.getByRole('button', { name: /Cliffs. Above the bay./ })).toHaveCount(1)
  await expect(dialog.locator('[aria-current]')).toContainText('Inlet')
  await p.screenshot({ path: info.outputPath('outline.png') })
  const field = dialog.getByRole('textbox')
  await field.fill('not present')
  await expect(dialog.getByRole('status')).toContainText('No matches')
  await field.press('Enter')
  await expect(dialog).toBeVisible()
  await field.fill('[a+b]')
  await expect(dialog.locator('mark')).toHaveText('[A+B]')
  await field.fill(' BLUE   boat ')
  await expect(dialog.getByRole('status')).toContainText('2 passages')
  await expect(dialog.locator('mark')).toHaveCount(2)
  await expect(dialog.locator('.passage-row').first()).toContainText('Cliffs. Above the bay.')
  await expect(dialog.locator('.passage-row').last()).toContainText('Shore')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  await p.screenshot({ path: info.outputPath('passages.png') })
  await dialog.getByRole('button', { name: /returned home/ }).tap()
  await expect(current).toHaveText('A blue boat returned home.')
  await expect(current).toBeInViewport()
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Next match').tap()
  await expect(current).toContainText('reached')
  await button(p, 'Previous match').tap()
  await expect(current).toContainText('returned home')
  await button(p, 'Return to sentence 1').tap()
  await expect(current).toHaveText('Inlet')
  await expect(button(p, 'Play')).toBeVisible()
  await p.keyboard.press('Control+f')
  await expect(field).toBeFocused()
  await button(p, 'Clear search').tap()
  await dialog.getByRole('button', { name: /Cliffs/ }).tap()
  await expect(current).toHaveText('Cliffs.')
  await openFind(p)
  await field.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(button(p, 'Find in document')).toBeFocused()
  await expect(current).toHaveText('Cliffs.')
})

test('recorded narration continues after search and returns to its earlier audio offset', async ({
  page: p,
}) => {
  await offline(p)
  await button(p, 'Play now').tap()
  const current = p.locator('.sentence[data-current=true]')
  await expect(current).toHaveAttribute('data-index', '1')
  const audio = p.locator('audio')
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(3)
  const dialog = await openFind(p)
  await dialog.getByRole('textbox').fill('lighthouse')
  await dialog.getByRole('textbox').press('Enter')
  await expect(current).toContainText('lighthouse')
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(39.4)
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Return to sentence 2').tap()
  await expect(current).toHaveAttribute('data-index', '1')
  await expect(button(p, 'Pause')).toBeVisible()
  await button(p, 'Pause').tap()
  const time = await audio.evaluate((el: HTMLAudioElement) => el.currentTime)
  expect(time).toBeGreaterThan(3)
  expect(time).toBeLessThan(12.7)
})

test('offline PDF page outline and search move the canvas and reading view together', async ({
  page: p,
}) => {
  await offline(p)
  const pdf = await PDFDocument.create()
  for (const label of ['Dawn', 'Noon', 'Dusk', 'Midnight']) {
    pdf.addPage([480, 620]).drawText(label + ' over the silent lake.', { x: 26, y: 450, size: 18 })
  }
  await button(p, 'Add document').tap()
  await p.locator('input[type=file]').setInputFiles({
    name: 'Light.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  })
  await expect(p.locator('.pdf-hit.on')).toBeVisible()
  const dialog = await openFind(p)
  await dialog.getByRole('button', { name: /Page 4/ }).tap()
  const sheet = p.locator('.pdf-hit.on')
  await expect(sheet).toHaveAttribute('title', /Midnight/)
  await expect(sheet).toBeInViewport()
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Return to sentence 1').tap()
  await expect(sheet).toHaveAttribute('title', /Dawn/)
  await expect(sheet).toBeInViewport()
  await button(p, 'Open reading view').tap()
  await openFind(p)
  await dialog.getByRole('textbox').fill('dusk')
  await dialog.getByRole('button', { name: /Page 3/ }).tap()
  await expect(p.locator('[data-current=true]')).toContainText('Dusk')
  await button(p, 'Open original PDF').tap()
  await expect(sheet).toHaveAttribute('title', /Dusk/)
  await expect(sheet).toBeInViewport()
})

test('long unstructured text has fallback locations and bounded, expandable search results', async ({
  page: p,
}) => {
  await offline(p)
  await paste(
    p,
    Array.from({ length: 85 }, (_, i) => 'Observation number ' + (i + 1) + '.').join('\n\n'),
  )
  const dialog = await openFind(p)
  await expect(dialog.locator('.passage-row').last()).toContainText('Observation number')
  await dialog.getByRole('textbox').fill('observation')
  await expect(dialog.getByRole('status')).toContainText('85 passages')
  await expect(dialog.locator('.passage-row')).toHaveCount(40)
  await button(p, 'Show 40 more').tap()
  await button(p, 'Show 5 more').tap()
  await dialog.getByRole('button', { name: /Observation number 85/ }).tap()
  await expect(p.locator('[data-current=true]')).toHaveAttribute('data-index', '84')
  await expect(p.locator('[data-current=true]')).toBeInViewport()
  await button(p, 'Dismiss navigation').tap()
  await expect(button(p, 'Return to sentence 1')).toHaveCount(0)
  await p.locator('.back').tap()
  await p.locator('.doc-open').filter({ hasText: 'The Quiet Coast' }).tap()
  await openFind(p)
  await expect(dialog.getByRole('textbox')).toHaveValue('')
})

test('Word headings and long results fit a short viewport and keep search local', async ({
  page: p,
}) => {
  await offline(p)
  const heading = (text: string) =>
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>' + text + '</w:t></w:r></w:p>'
  const body =
    heading('Before sunrise') +
    heading('Morning light') +
    '<w:p><w:r><w:t>' +
    'sea '.repeat(47) +
    'needle-in-paper at the pier.</w:t></w:r></w:p>'
  const xml =
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    body +
    '</w:body></w:document>'
  await button(p, 'Add document').tap()
  await p.locator('input[type=file]').setInputFiles({
    name: 'Morning.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: Buffer.from(zipSync({ 'word/document.xml': strToU8(xml) })),
  })
  await expect(p.locator('.prose .heading')).toHaveCount(2)
  await p.setViewportSize({ width: 375, height: 320 })
  const requests: string[] = []
  p.on('request', (request) => requests.push(request.url()))
  const dialog = await openFind(p)
  await expect(dialog.locator('.passage-row')).toHaveCount(2)
  await dialog.getByRole('textbox').fill('needle-in-paper')
  await expect(dialog.locator('mark')).toBeInViewport()
  await expect(dialog.locator('.passage-row')).toContainText('Morning light')
  await dialog.locator('mark').tap()
  await expect(p.locator('[data-current=true]')).toContainText('needle-in-paper')
  expect(requests.filter((url) => url.includes('needle-in-paper'))).toEqual([])
})
