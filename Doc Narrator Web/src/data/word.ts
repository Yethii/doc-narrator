import { unzipSync } from 'fflate'
import { splitText } from './parse'
import type { Segment } from './store'

const namespaces = [
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]

export async function wordParts(file: Blob) {
  // Only open the main document. Never resolve hyperlinks, templates or embedded objects.
  if (file.size > 64 * 1024 * 1024) throw Error('Word file exceeds 64 MB.')
  const path = 'word/document.xml'
  const limit = 12 * 1024 * 1024
  let found = false
  const contents = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, originalSize, size }) {
      if (name !== path) return false
      if (found || originalSize > limit || size > limit) throw Error('Invalid Word document size.')
      found = true
      return true
    },
  })[path]
  if (!contents?.length || contents.length > limit) throw Error('Missing Word text.')
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(contents)
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported XML declarations.')
  const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement
  const ns = root.namespaceURI
  if (!ns || !namespaces.includes(ns) || root.localName !== 'document') throw Error('Invalid Word XML.')
  const body = root.getElementsByTagNameNS(ns, 'body')[0]
  if (!body) throw Error('Missing document body.')
  const parts: Segment[] = []
  const push = (text: string, type?: Segment['type']) => {
    const block = parts.length
    for (const part of splitText(text.replace(/\s+/g, ' ').trim())) {
      parts.push({ text: part.text, block, type })
    }
  }
  const child = (el: Element | undefined, name: string) =>
    el && Array.from(el.children).find((c) => c.namespaceURI === ns && c.localName === name)
  const value = (el?: Element) => el?.getAttributeNS(ns, 'val') ?? ''
  function walk(el: Element, depth: number, row?: string[], paragraph?: string[]) {
    if (depth > 100) throw Error('Word nesting limit exceeded.')
    if (el.namespaceURI !== ns) return
    switch (el.localName) {
      case 'del':
      case 'moveFrom':
      case 'pPr':
      case 'rPr':
      case 'drawing':
      case 'object':
      case 'pict':
        return
      case 'r': {
        const hidden = child(child(el, 'rPr'), 'vanish')
        if (hidden && !/^(0|false|off)$/i.test(value(hidden))) return
        break
      }
      case 't':
        paragraph?.push(el.textContent || '')
        return
      case 'tab':
      case 'br':
      case 'cr':
        paragraph?.push(' ')
        return
      case 'noBreakHyphen':
        paragraph?.push('-')
        return
      case 'tr': {
        const cells: string[] = []
        for (const c of el.children) walk(c, depth + 1, cells)
        const text = cells.join(' | ')
        if (row) row.push(text)
        else push(text, 'table')
        return
      }
      case 'p': {
        const words: string[] = []
        for (const c of el.children) walk(c, depth + 1, row, words)
        const text = words.join('').trim()
        if (!text) return
        if (row) {
          row.push(text)
          return
        }
        const props = child(el, 'pPr')
        const style = value(child(props, 'pStyle'))
        if (/^(heading|title|subtitle)/i.test(style) || child(props, 'outlineLvl')) push(text, 'heading')
        else if (child(props, 'numPr') || /^list/i.test(style)) push(text, 'bullet')
        else push(text)
        return
      }
    }
    for (const c of el.children) walk(c, depth + 1, row, paragraph)
  }
  walk(body, 0)
  if (!parts.length) throw Error('No readable Word text.')
  return parts
}
