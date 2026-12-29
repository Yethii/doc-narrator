import { bookPath, epubArchive } from './epubArchive'
import { splitText } from './parse'
import type { Segment } from './store'

const clean = (value: string) => value.replace(/\s+/g, ' ').trim()
const label = (el?: Element | null) => clean(el?.textContent || '').slice(0, 300)
const attr = (el: Element, name: string) => el.getAttribute(name)?.trim() || ''
const children = (el: Element, name: string) =>
  Array.from(el.children).filter((c) => c.localName === name)

function xml(source: string, rootName: string) {
  if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source)) throw Error('Unsafe EPUB metadata.')
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  if (
    doc.documentElement.localName !== rootName ||
    doc.getElementsByTagNameNS('*', 'parsererror').length
  )
    throw Error('Invalid EPUB metadata.')
  return doc.documentElement
}

function xhtmlBody(source: string) {
  // HTML parsing treats <title/> and <script/> as open raw-text elements.
  // Prefer a detached XML document for XHTML. Remove only the simple HTML5
  // doctype and never pass DTDs or processing instructions to the XML parser.
  const xml = source.replace(/^([\s\uFEFF]*(?:<\?xml\s[^?]*\?>\s*)?)<!DOCTYPE\s+html\s*>/i, '$1')
  if (/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(xml)) return
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.documentElement.localName !== 'html' || doc.getElementsByTagNameNS('*', 'parsererror').length)
    return
  return doc.documentElement
}

function inertPage(source: string, xhtml = false) {
  // Reject pathological node counts before constructing a DOM, even for small ZIPs.
  let tags = 0
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '<' && ++tags > 100000) throw Error('EPUB markup limit exceeded.')
  }
  if (/<!ENTITY/i.test(source)) throw Error('Unsupported EPUB entities.')
  // A detached template has no browsing context. Even while parsing, resources must
  // never load. Only strings leave this fragment, never nodes, attributes or HTML.
  const template = document.createElement('template')
  const root = xhtml ? xhtmlBody(source) : undefined
  if (!root) template.innerHTML = source
  const page = root || template.content
  page
    .querySelectorAll(
      'script,style,link,base,meta,iframe,object,embed,svg,canvas,audio,video,img,picture,form,template,noscript,rt,rp,[hidden],[aria-hidden="true"],[role="doc-pagebreak"]',
    )
    .forEach((el) => el.remove())
  return page
}

async function contents(
  read: Awaited<ReturnType<typeof epubArchive>>['read'],
  path: string,
  ncx: boolean,
) {
  const labels = new Map<string, string>()
  function add(href: string, text: string) {
    if (!href || !text) return
    try {
      const key = bookPath(path, href)
      if (!labels.has(key)) labels.set(key, text)
    } catch {
      // External or malformed navigation links are never followed.
    }
  }
  const source = await read(path)
  if (ncx) {
    // Older NCX files commonly carry an external DOCTYPE. Parse as inert markup.
    const page = inertPage(source)
    for (const point of page.querySelectorAll('navpoint')) {
      const target = point.querySelector(':scope > content')
      if (target) add(attr(target, 'src'), label(point.querySelector(':scope > navlabel')))
    }
  } else {
    const page = inertPage(source)
    const nav =
      Array.from(page.querySelectorAll('nav')).find(
        (n) => attr(n, 'epub:type').split(/\s+/).includes('toc') || attr(n, 'role') === 'doc-toc',
      ) || page.querySelector('nav')
    for (const a of nav?.querySelectorAll('a[href]') || []) add(attr(a, 'href'), label(a))
  }
  return labels
}

const blockTags = new Set(
  'address article aside blockquote caption dd div dl dt figcaption figure footer header li main ol p pre section table tr ul'.split(
    ' ',
  ),
)
function chapter(
  source: string,
  parts: Segment[],
  fallback: string,
  bookTitle: string,
  ordinal: number,
  xhtml: boolean,
) {
  const page = inertPage(source, xhtml)
  const title = label(page.querySelector('title'))
  page.querySelectorAll('head,title,nav,[role="navigation"]').forEach((el) => el.remove())
  const start = parts.length
  let fragments: string[] = []
  function push(text: string, type?: Segment['type']) {
    const block = parts.length
    // Bound work before passing a long unbroken run to the sentence segmenter.
    if (text.length > 65536) throw Error('EPUB paragraph too large.')
    for (const sentence of splitText(text)) {
      if (parts.length >= 50000) throw Error('Too many EPUB sentences.')
      parts.push({ text: sentence.text, block, type })
    }
  }
  function flush(type?: Segment['type']) {
    const text = clean(fragments.join(''))
    fragments = []
    if (!text) return
    if (parts.length === start && type !== 'heading') {
      const heading = fallback || (title !== bookTitle && title) || (ordinal && 'Chapter ' + ordinal)
      if (heading && heading !== text) push(heading, 'heading')
      else if (heading) type = 'heading'
    }
    push(text, type)
  }
  function walk(node: Node, depth: number, type?: Segment['type']) {
    if (depth > 96) throw Error('EPUB nesting limit exceeded.')
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      fragments.push(node.nodeValue || '')
      return
    }
    if (!(node instanceof Element)) return
    const tag = node.localName
    if (
      /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr(node, 'style')) ||
      attr(node, 'epub:type').split(/\s+/).includes('pagebreak')
    )
      return
    if (tag === 'br') return flush(type)
    const heading = /^h[1-6]$/.test(tag) || attr(node, 'role') === 'heading'
    const block = heading || blockTags.has(tag)
    if (block) flush(type)
    const kind = heading
      ? 'heading'
      : tag === 'li'
        ? 'bullet'
        : tag === 'blockquote'
          ? 'quote'
          : tag === 'pre'
            ? 'code'
            : tag === 'tr'
              ? 'table'
              : type
    if ((tag === 'td' || tag === 'th') && fragments.length) fragments.push(' | ')
    for (const child of node.childNodes) walk(child, depth + 1, kind)
    if (block) flush(kind)
  }
  for (const child of page.childNodes) walk(child, 0)
  flush()
}

export async function readEpub(file: Blob) {
  const { read, has } = await epubArchive(file)
  if (has('mimetype') && (await read('mimetype', 128)).trim() !== 'application/epub+zip')
    throw Error('Invalid EPUB type.')
  if (has('META-INF/encryption.xml')) {
    const encryption = xml(await read('META-INF/encryption.xml'), 'encryption')
    const methods = Array.from(encryption.getElementsByTagNameNS('*', 'EncryptionMethod'))
    // Font obfuscation never requires decoding fonts. Leave protected books as copies.
    const fonts = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC']
    if (!methods.length || methods.some((m) => !fonts.includes(attr(m, 'Algorithm'))))
      throw Error('Protected EPUB.')
  }
  const container = xml(await read('META-INF/container.xml'), 'container')
  const roots = Array.from(container.getElementsByTagNameNS('*', 'rootfile'))
  const root = roots.find((n) => attr(n, 'media-type') === 'application/oebps-package+xml') || roots[0]
  const opf = bookPath('', attr(root, 'full-path'))
  const pkg = xml(await read(opf), 'package')
  const title = label(children(pkg, 'metadata')[0]?.getElementsByTagNameNS('*', 'title')[0])
  const manifest = new Map<string, Element>()
  let nav: Element | undefined
  for (const item of children(children(pkg, 'manifest')[0], 'item')) {
    const id = attr(item, 'id')
    if (!id || manifest.has(id)) throw Error('Invalid EPUB manifest.')
    manifest.set(id, item)
    if (attr(item, 'properties').split(/\s+/).includes('nav')) nav = item
  }
  const spine = children(pkg, 'spine')[0]
  const toc = nav || manifest.get(attr(spine, 'toc'))
  const pathFor = (item: Element) => bookPath(opf, attr(item, 'href'))
  const labels = toc ? await contents(read, pathFor(toc), !nav) : undefined
  const parts: Segment[] = []
  const paths = new Set<string>()
  const refs = children(spine, 'itemref')
  for (const ref of refs) {
    if (attr(ref, 'linear').toLowerCase() === 'no') continue
    const item = manifest.get(attr(ref, 'idref'))
    if (!item) throw Error('Missing EPUB spine item.')
    if (item === toc) continue
    const media = attr(item, 'media-type')
    if (media.startsWith('image/')) continue
    if (media !== 'application/xhtml+xml' && media !== 'text/html')
      throw Error('Unsupported EPUB chapter.')
    const path = pathFor(item)
    if (paths.has(path) || paths.size >= 1024) throw Error('Invalid EPUB reading order.')
    paths.add(path)
    chapter(
      await read(path, 4 * 1024 * 1024),
      parts,
      labels?.get(path) || '',
      title,
      refs.length > 1 ? paths.size : 0,
      media === 'application/xhtml+xml',
    )
  }
  if (!parts.length) throw Error('No readable EPUB text.')
  return { parts, title }
}
