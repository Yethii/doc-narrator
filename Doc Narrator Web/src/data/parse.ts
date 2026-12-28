import { marked, type Token } from 'marked'
import type { Kind, RecordInfo, Segment } from './store'

const breaker = new Intl.Segmenter('en', { granularity: 'sentence' })
export function splitText(text: string) {
  const sections: { text: string; index: number }[] = []
  for (const chunk of breaker.segment(text)) {
    let start = chunk.index,
      rest = chunk.segment
    while (rest.length > 320) {
      let end = rest.lastIndexOf(' ', 300)
      if (end < 110) end = 295
      sections.push({ text: rest.slice(0, end), index: start })
      start += end
      rest = rest.slice(end)
    }
    if (rest.trim()) sections.push({ text: rest, index: start })
  }
  return sections
    .map(({ text, index }) => ({
      text: text.trim(),
      index: index + text.length - text.trimStart().length,
    }))
    .filter((s) => s.text)
}
function plain(tokens: Token[]): string {
  return tokens
    .map((t) => {
      if (t.type === 'html') return ''
      if (t.type === 'br') return ' '
      if ('tokens' in t && t.tokens?.length) return plain(t.tokens)
      return 'text' in t ? t.text : t.raw
    })
    .join('')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
}
export function parseText(input: string, markdown = false) {
  const parts: Segment[] = []
  const push = (line: string, type?: Segment['type']) => {
    const block = parts.length
    for (const { text } of splitText(line.replace(/\s+/g, ' ').trim())) parts.push({ text, block, type })
  }
  if (markdown) {
    for (const t of marked.lexer(input)) {
      switch (t.type) {
        case 'space':
        case 'hr':
        case 'html':
        case 'def':
          break
        case 'table':
          for (const row of [t.header, ...t.rows])
            push(row.map((c: { tokens: Token[] }) => plain(c.tokens)).join(' | '), 'table')
          break
        case 'list':
          for (const item of t.items) push(plain(item.tokens), 'bullet')
          break
        case 'code':
          push(t.text, 'code')
          break
        case 'heading':
          push(plain(t.tokens ?? []), 'heading')
          break
        case 'blockquote':
          push(plain(t.tokens ?? []), 'quote')
          break
        default:
          push(plain([t]))
      }
    }
  } else {
    input
      .replace(/\r\n?/g, '\n')
      .split(/\n+/)
      .forEach((line) => push(line))
  }
  return parts
}
export function makeDoc(
  title: string,
  kind: Kind,
  parts: Segment[],
  extra: Partial<RecordInfo> = {},
): RecordInfo {
  if (!parts.length && kind !== 'File')
    throw Error('No readable text found. Try a text-based PDF or paste the text instead.')
  const now = Date.now()
  return {
    title: title.trim() || parts[0].text.slice(0, 74),
    id: crypto.randomUUID(),
    kind,
    parts,
    created: now,
    last: 0,
    art: now % 6,
    pos: 0,
    favorite: false,
    finished: false,
    marks: [],
    chat: [],
    ...extra,
  }
}

async function fromHtml(source: string, url = 'https://localhost/') {
  const { Readability } = await import('@mozilla/readability')
  // Parse in an inert template. No page scripts, images or styles enter the reader.
  const template = document.createElement('template')
  template.innerHTML = source
  template.content
    .querySelectorAll('script,style,iframe,link,object,img,video,audio,svg,form,noscript,base')
    .forEach((n) => n.remove())
  const page = document.implementation.createHTMLDocument()
  page.body.append(template.content)
  const backup = page.body.textContent || ''
  const title = page.querySelector('title,h1')?.textContent || new URL(url).hostname
  const article = new Readability(page, { charThreshold: 80 }).parse()
  const output = document.createElement('template')
  output.innerHTML = article?.content || ''
  const paragraphs = Array.from(output.content.querySelectorAll('p,h1,h2,h3,h4,li,pre'))
    .map((x) => x.textContent?.trim())
    .filter(Boolean)
  return makeDoc(
    article?.title || title,
    'Article',
    parseText(paragraphs.join('\n') || article?.textContent || backup),
  )
}
export async function importURL(input: string) {
  const url = new URL(input.trim().includes('://') ? input.trim() : 'https://' + input.trim())
  if (url.protocol !== 'https:' || url.username || url.password)
    throw Error('Use a public HTTPS article address.')
  let res: Response
  try {
    res = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw Error(
      'Could not read this site directly. Save it as a PDF or HTML file, or paste the article here.',
    )
  }
  if (!res.ok) throw Error('The website declined the request. Try pasting the text instead.')
  if (res.headers.get('content-type')?.includes('application/pdf')) {
    const name = url.pathname.split('/').pop() || 'article'
    return importFile(
      new File([await res.blob()], /\.pdf$/i.test(name) ? name : name + '.pdf', {
        type: 'application/pdf',
      }),
    )
  }
  const html = await res.text()
  const doc = await fromHtml(html, url.href)
  return { doc: { ...doc, url: url.href }, source: new Blob([html], { type: 'text/html' }) }
}
export function isEpub(name: string, mime = '') {
  return /\.epub$/i.test(name) || mime === 'application/epub+zip'
}

export function isWord(name: string, mime = '') {
  return (
    /\.docx$/i.test(name) ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  )
}

export async function importFile(file: File, update?: (s: string) => void) {
  try {
    return await readFile(file, update)
  } catch {
    // Keep the original, including scans, encrypted PDFs and formats without a reader.
    const doc = makeDoc(file.name || 'Shared file', 'File', [])
    if (isEpub(file.name, file.type)) doc.epubUnreadable = true
    else if (isWord(file.name, file.type)) doc.wordUnreadable = true
    return { doc, source: file }
  }
}

async function readFile(file: File, update?: (s: string) => void) {
  const title = file.name.replace(/\.[a-z0-9]+$/i, '')
  if (!file.size) throw Error('This file is empty.')
  if (isEpub(file.name, file.type)) {
    update?.('Reading EPUB chapters…')
    const { readEpub } = await import('./epub')
    const book = await readEpub(file)
    return { doc: makeDoc(book.title || title, 'EPUB', book.parts), source: file }
  }
  if (isWord(file.name, file.type)) {
    update?.('Reading Word document…')
    const { wordParts } = await import('./word')
    return { doc: makeDoc(title, 'Word', await wordParts(file)), source: file }
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const { parsePDF } = await import('./pdf')
    return { doc: await parsePDF(file, title, update), source: file }
  }
  if (!/\.(md|markdown|txt|html?|text)$/i.test(file.name) && !file.type.startsWith('text/'))
    throw Error('Choose a PDF, EPUB, DOCX, Markdown, text or HTML file.')
  const text = await file.text()
  if (/\.html?$/i.test(file.name) || file.type === 'text/html')
    return { doc: await fromHtml(text), source: file }
  const md = /\.(md|markdown)$/i.test(file.name) || file.type === 'text/markdown'
  return { doc: makeDoc(title, md ? 'Markdown' : 'Text', parseText(text, md)), source: file }
}
