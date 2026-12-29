import { test, expect } from '@playwright/test'
import { zipSync, strToU8 } from 'fflate'
import { ready, button } from './steps'
test('Well formed XHTML fetches no resources', async ({ page: p }) => {
  const outside: string[] = []
  await p.context().route('https://epub.invalid/**', (r) => {
    outside.push(r.request().url())
    return r.abort()
  })
  await ready(p)
  const title =
    '<title/><script src="https://epub.invalid/test.js"/><link rel="stylesheet" href="https://epub.invalid/css"/>'
  const files = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml':
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'book.opf':
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Water</dc:title><dc:identifier id="id">water</dc:identifier><dc:language>en</dc:language></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>',
    'one.xhtml':
      '<html xmlns="http://www.w3.org/1999/xhtml"><head>' +
      title +
      '</head><body><img src="https://epub.invalid/image"/><iframe src="https://epub.invalid/frame"/><h1>Start</h1><p>First passage.</p></body></html>',
    'two.xhtml':
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Later</title></head><body><p>Second passage.</p></body></html>',
  }
  const buffer = Buffer.from(
    zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 0 }),
  )
  await button(p, 'Add document').tap()
  await p
    .getByLabel('Select files')
    .setInputFiles({ name: 'Water.epub', mimeType: 'application/epub+zip', buffer })
  await expect(p.locator('.prose')).toContainText('Second passage.')
  await expect(p.locator('.prose')).toContainText('First passage.', { timeout: 1500 })
  expect(outside).toEqual([])
})
