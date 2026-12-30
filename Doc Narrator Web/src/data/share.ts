import { isTransfer, readTransfer } from './transfer'
import { importFile, makeDoc, parseText } from './parse'
import type { Imported } from './store'

export async function filesToItems(files: Iterable<File>, update?: (text: string) => void) {
  const items: Imported[] = []
  for (const file of files) {
    update?.('Opening ' + file.name)
    if (await isTransfer(file)) {
      if (items.length) throw Error('Choose one Doc Narrator transfer at a time.')
      const transfer = await readTransfer(file, update)
      items.push({ doc: transfer.doc, transfer })
    } else {
      if (items[0]?.transfer) throw Error('Choose one Doc Narrator transfer at a time.')
      items.push(await importFile(file, update))
    }
  }
  if (!items.length) throw Error('No files received. Try Choose files.')
  return items
}

function sharedText(text: string, title = ''): Imported {
  if (!text.trim()) throw Error('No text or files found. Try Choose files.')
  return {
    doc: makeDoc(title, 'Text', parseText(text)),
    source: new Blob([text], { type: 'text/plain' }),
  }
}

// Shortcuts packages the selection as one ZIP so names and original bytes travel together.
// A regular file picker import never automatically expands archives.
export async function fromClipboard(input: string, update?: (text: string) => void) {
  const value = input.trim()
  if (!value.startsWith('UEsDB'))
    throw Error(
      'No shared archive found. Run Send to Doc Narrator first. For plain text, use Add document → Paste text.',
    )
  const limit = 32 * 1024 * 1024
  const tooBig = 'For large transfers, save to Files and use Choose files instead.'
  if (value.length > limit * 1.45) throw Error(tooBig)
  const { unzipSync } = await import('fflate')
  let files: File[]
  try {
    const binary = atob(value)
    const data = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
    let total = 0,
      count = 0
    const entries = unzipSync(data, {
      filter: ({ name, originalSize }) => {
        if (name.endsWith('/') || /(^|\/)(__MACOSX\/|\.DS_Store$|\._)/.test(name)) return false
        total += originalSize
        if (++count > 100 || total > limit) throw Error(tooBig)
        return true
      },
    })
    files = Object.entries(entries).map(([path, bytes]) => {
      const name = path.split('/').pop() || 'Shared file'
      const isPDF = new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-'
      return new File([bytes.slice().buffer], name, { type: isPDF ? 'application/pdf' : '' })
    })
  } catch (e) {
    if (e instanceof Error && e.message === tooBig) throw e
    throw Error('The shared copy was incomplete. Share it again or use Choose files.')
  }
  return filesToItems(files, update)
}

export async function receiveShare(token: string) {
  if (!/^[0-9a-f-]{36}$/.test(token)) throw Error('Share failed. Choose the original file to retry.')
  const inbox = await caches.open('doc-share-inbox')
  const key = '/incoming/' + token
  const response = await inbox.match(key)
  if (!response) throw Error('Share expired. Please share again.')
  try {
    const form = await response.formData()
    const files = form.getAll('files').filter((f): f is File => f instanceof File && !!f.name)
    if (files.length) return await filesToItems(files)
    const get = (k: string) => (typeof form.get(k) === 'string' ? String(form.get(k)).trim() : '')
    const text = [...new Set([get('text'), get('url')])].filter(Boolean).join('\n')
    return [sharedText(text || get('title'), get('title'))]
  } finally {
    await inbox.delete(key)
  }
}
