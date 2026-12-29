import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { strToU8, zipSync } from 'fflate'
import { ready, nav, button } from './steps'

const trap = 'https://epub.invalid'
const first = '<h1>The <em>crossing</em></h1><p>We left at dawn. The lake was still.</p>'
const container =
  '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
const pkg = `<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Lake &amp; Sky</dc:title></metadata>
  <manifest>
    <item id="last" href="last.xhtml" media-type="application/xhtml+xml"/>
    <item id="extra" href="extra.xhtml" media-type="application/xhtml+xml"/>
    <item id="first" href="../Text/early%20morning.xhtml#start" media-type="application/xhtml+xml"/>
    <item id="nav" properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="nav"/><itemref idref="first"/><itemref idref="extra" linear="no"/><itemref idref="last"/></spine>
</package>`
const page = (body: string) =>
  `<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><head><title>Lake &amp; Sky</title></head><body>${body}</body></html>`
function book(overrides: Record<string, string> = {}) {
  const entries = {
    'META-INF/container.xml': container,
    'OPS/package.opf': pkg,
    'OPS/nav.xhtml': page('<nav epub:type="toc"><a href="last.xhtml#end">The return</a></nav>'),
    'OPS/last.xhtml': page('<p>We rowed home.</p>'),
    'OPS/extra.xhtml': page('<h1>Answers</h1>'),
    'Text/early morning.xhtml': page(first),
    ...overrides,
  }
  return Buffer.from(
    zipSync({
      mimetype: [strToU8('application/epub+zip'), { level: 0 }],
      ...Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, strToU8(value)])),
    }),
  )
}
async function openBook(
  p: Page,
  buffer: Buffer,
  name = 'lake.EPUB',
  mimeType = 'application/octet-stream',
) {
  await button(p, 'Add document').tap()
  await p.getByLabel('Select files').setInputFiles({ name, mimeType, buffer })
}

async function exportCopy(p: Page, buffer: Buffer, name: string) {
  const download = p.waitForEvent('download')
  await button(p, 'Save a copy').tap()
  const file = await download
  expect(file.suggestedFilename()).toBe(name)
  expect((await readFile(await file.path())).equals(buffer)).toBe(true)
}

test('first import offline, spine order, chapter navigation, resume and original export', async ({
  page: p,
}) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  const buffer = book()
  await openBook(p, buffer)
  await expect(p.locator('.prose h1')).toHaveText('Lake & Sky')
  await expect(p.locator('.prose .eyebrow')).toContainText('EPUB')
  await expect(p.locator('.prose p')).toHaveText([
    'The crossing',
    'We left at dawn. The lake was still.',
    'The return',
    'We rowed home.',
  ])
  await expect(p.locator('.prose .heading')).toHaveText(['The crossing', 'The return'])
  await p.getByLabel('Chapter', { exact: true }).selectOption({ label: 'The return' })
  await expect(p.locator('.sentence[data-current=true]')).toHaveText('The return')
  await p.reload()
  await expect(p.locator('.sentence[data-current=true]')).toHaveText('The return')
  await button(p, 'Document options').tap()
  await exportCopy(p, buffer, 'lake.EPUB')
})

test('MIME import keeps links as text and makes no external requests', async ({ page: p }) => {
  const requests: string[] = []
  p.context().on('request', (req) => {
    if (req.url().startsWith(trap)) requests.push(req.url())
  })
  await p.context().route(trap + '/**', (route) => route.abort())
  await ready(p)
  const body = `<link rel="stylesheet" href="${trap}/sheet"/><style>@import "${trap}/css";</style>
    <script>document.title="Unwanted"; fetch("${trap}/script")</script>
    <img src="${trap}/pixel" onerror="fetch('${trap}/handler')" />
    <iframe src="${trap}/frame"></iframe><svg><image href="${trap}/svg"/></svg>
    <p hidden>Hidden</p><span aria-hidden="true">Hidden</span><nav>Navigation</nav>
    <h2>First</h2><ul><li>Read <a href="${trap}/link">this</a>.</li></ul>
    <blockquote><p>Stay&nbsp;here.</p></blockquote>`
  await openBook(
    p,
    book({ 'Text/early morning.xhtml': page(body) }),
    'no-extension',
    'application/epub+zip',
  )
  await expect(p.locator('.prose p')).toHaveText([
    'First',
    'Read this.',
    'Stay here.',
    'The return',
    'We rowed home.',
  ])
  await expect(p.locator('.prose .bullet')).toHaveText('Read this.')
  await expect(p.locator('.prose .quote')).toHaveText('Stay here.')
  await expect(p.locator('.prose a, .prose img, .prose script')).toHaveCount(0)
  expect(requests).toEqual([])
})

test('unsafe or damaged books remain intact as copies without a partial reader', async ({ page: p }) => {
  await ready(p)
  const remote: string[] = []
  await p.context().route(trap + '/**', (route) => {
    remote.push(route.request().url())
    return route.abort()
  })
  const badPath = (path: string) => book({ 'OPS/package.opf': pkg.replace('last.xhtml', path) })
  const forged = book()
  const header = forged.lastIndexOf('Text/early morning.xhtml') - 46
  const local = forged.readUInt32LE(header + 42)
  // Forge both sizes so a validator checking only ZIP metadata would accept it.
  forged.writeUInt32LE(8, header + 24)
  forged.writeUInt32LE(8, local + 22)
  const corrupt = book()
  corrupt.writeUInt32LE(0, header + 16)
  corrupt.writeUInt32LE(0, local + 14)
  const duplicate = book({ 'OPS/copy.xhtml': page('duplicate') })
  for (const offset of [duplicate.indexOf('OPS/copy.xhtml'), duplicate.lastIndexOf('OPS/copy.xhtml')])
    duplicate.write('OPS/last.xhtml', offset)
  const cases = [
    badPath('../../outside.xhtml'),
    badPath(trap + '/chapter'),
    badPath('missing.xhtml'),
    book({ '../rogue': 'bad' }),
    book({ 'META-INF/container.xml': '<!DOCTYPE container [<!ENTITY bad "value">]>' + container }),
    book({ 'OPS/last.xhtml': 'x'.repeat(4 * 1024 * 1024 + 1) }),
    book({
      'META-INF/encryption.xml': '<encryption><EncryptionMethod Algorithm="protected"/></encryption>',
    }),
    book({
      'Text/early morning.xhtml': page('<img src="cover.png"/>'),
      'OPS/last.xhtml': page('<canvas></canvas>'),
    }),
    forged,
    corrupt,
    duplicate,
    Buffer.from('broken'),
  ]
  await button(p, 'Add document').tap()
  await p.getByLabel('Select files').setInputFiles(
    cases.map((buffer, i) => ({
      name: 'bad' + i + '.epub',
      mimeType: 'application/epub+zip',
      buffer,
    })),
  )
  await expect(
    p
      .locator('.doc-row')
      .filter({ hasText: /bad\d+\.epub/ })
      .filter({ hasText: 'Copy only' }),
  ).toHaveCount(cases.length)
  await p.locator('.doc-open').filter({ hasText: 'bad0.epub' }).tap()
  await expect(p.getByRole('dialog')).toContainText('unprotected EPUB')
  await expect(p.getByRole('dialog').getByRole('button', { name: 'Open reader' })).toHaveCount(0)
  await exportCopy(p, cases[0], 'bad0.epub')
  expect(remote).toEqual([])
})

test('Kokoro speaks the imported book across an EPUB chapter boundary offline', async ({ page: p }) => {
  test.setTimeout(180000)
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await openBook(p, book())
  await expect(p.locator('.prose .heading')).toHaveCount(2)
  await button(p, 'Play').tap()
  await expect(p.locator('.sentence[data-current=true]')).toHaveText('The return', { timeout: 60000 })
  await button(p, 'Pause').tap()
})

test('shared EPUB 2 uses NCX labels and upgrades a renamed legacy copy in place', async ({
  page: p,
}) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  const buffer = book({
    'OPS/package.opf': pkg
      .replace('version="3.0"', 'version="2.0"')
      .replace(
        'properties="nav" href="nav.xhtml" media-type="application/xhtml+xml"',
        'href="toc.ncx" media-type="application/x-dtbncx+xml"',
      )
      .replace('<spine>', '<spine toc="nav">'),
    'OPS/toc.ncx': `<!DOCTYPE ncx SYSTEM "${trap}/ncx.dtd"><ncx><navMap>
      <navPoint><navLabel><text>Homeward</text></navLabel><content src="last.xhtml"/></navPoint>
    </navMap></ncx>`,
  })
  await button(p, 'Send to Doc Narrator').tap()
  await p.getByLabel('Paste shared file here').evaluate(
    (input, text) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData }))
    },
    Buffer.from(zipSync({ 'Journey.epub': buffer })).toString('base64'),
  )
  await expect(p.locator('.prose .heading')).toHaveText(['The crossing', 'Homeward'])
  // Recreate an older copy-only library record, keeping the original and URL.
  await p.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          const tx = req.result.transaction('docs', 'readwrite')
          const docs = tx.objectStore('docs')
          const id = location.hash.split('/').pop()!
          const record = docs.get(id)
          record.onsuccess = () =>
            docs.put({ ...record.result, kind: 'File', parts: [], title: 'Renamed' }, id)
          tx.oncomplete = () => {
            req.result.close()
            resolve()
          }
          tx.onabort = () => reject(tx.error)
        }
      }),
  )
  await p.reload()
  await expect(p.locator('.prose h1')).toHaveText('Renamed')
  await expect(p.locator('.prose .heading')).toHaveText(['The crossing', 'Homeward'])
  await button(p, 'Document options').tap()
  await exportCopy(p, buffer, 'Journey.epub')
})

test('offline trial from EPUB to a saved recording, search, listening and captions', async ({
  page: p,
}) => {
  test.setTimeout(200000)
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await openBook(p, book())
  await button(p, 'Voice and saved audio').tap()
  await button(p, 'Pronunciation dictionary').tap()
  await p.getByLabel('Written term').fill('lake')
  await p.getByLabel('Say as').fill('mountain lake')
  await button(p, 'Add pronunciation').tap()
  await expect(button(p, 'Edit lake')).toBeVisible()
  await button(p, 'Close').tap()
  await button(p, 'Close').tap()
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 100000 })
  await p.reload()
  await p.locator('.back').tap()
  await button(p, 'Downloaded').tap()
  await p.getByLabel('Filter by format').selectOption('EPUB')
  await expect(p.locator('.doc-row')).toHaveCount(1)
  await p.locator('.doc-open').first().tap()
  await button(p, 'Find in document').tap()
  const field = p.getByRole('dialog').getByRole('textbox')
  await field.fill('lake was still')
  await field.press('Enter')
  await button(p, 'Listening mode').tap()
  await expect(p.locator('.listening-current')).toContainText('The lake was still.')
  await button(p, 'Exit listening mode').tap()
  await button(p, 'Audio options').tap()
  await p.locator('summary').filter({ hasText: 'Export transcript' }).tap()
  const dl = p.waitForEvent('download')
  await button(p, 'VTT').tap()
  expect(await readFile(await (await dl).path(), 'utf8')).toContain('The lake was still.')
})
