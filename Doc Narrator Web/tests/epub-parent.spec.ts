import { test, expect } from '@playwright/test'
import { zipSync, strToU8 } from 'fflate'
import { ready, button } from './steps'
for (const [kind, title] of [
  ['normal', '<title>Water</title>'],
  ['empty title', '<title/>'],
  ['empty script', '<title>Water</title><script src="local.js"/>'],
]) {
  test('XHTML ' + kind, async ({ page: p }) => {
    await ready(p)
    await p.context().setOffline(true)
    await p.reload()
    const files = {
      mimetype: 'application/epub+zip',
      'META-INF/container.xml':
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      'book.opf':
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Water</dc:title><dc:identifier id="id">water</dc:identifier><dc:language>en</dc:language></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>',
      'one.xhtml':
        '<html xmlns="http://www.w3.org/1999/xhtml"><head>' +
        title +
        '</head><body><h1>Start</h1><p>First passage.</p></body></html>',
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
  })
}
