import { openDB, type DBSchema } from 'idb'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { isEpub, isWord } from './parse'
import packs from '../packs.json'

export type Pack = keyof typeof packs
export type Kind = 'PDF' | 'EPUB' | 'Word' | 'Text' | 'Markdown' | 'Article' | 'File'
export type Segment = {
  text: string
  block: number
  type?: 'heading' | 'bullet' | 'quote' | 'code' | 'table'
  page?: number
  bounds?: number[][] // normalized left, top, width, height for PDF fragments
}
export type Annotation = { index: number; note: string }
export type Turn = {
  question: string
  answer: string
  refs: number[]
  engine: string
  date: number
  summary?: boolean
}
export type Recording = {
  id: string
  voice: string
  duration: number
  bytes: number
  origin: 'Mac' | 'This device' | 'Earlier recording' | 'Sample' | 'Transferred'
  created?: number
  paper?: boolean
}
export type RecordInfo = {
  id: string
  title: string
  kind: Kind
  wordUnreadable?: boolean
  epubUnreadable?: boolean
  sourceBytes?: number
  sourceName?: string
  audioBytes?: number
  recordings?: Recording[]
  activeRecording?: string
  created: number
  last: number
  art: number
  parts: Segment[]
  pageCount?: number
  pageRatios?: number[]
  url?: string
  pos: number
  finished: boolean
  favorite: boolean
  marks: Annotation[]
  chat: Turn[]
  starter?: boolean
  audioVoice?: string
  duration?: number
  offset?: number
}
export const macDraftKey = (id: string) => 'mac-draft/' + id
export type MacDraft = {
  id: string
  hash: string
  voice: string
  paper: boolean
  parts: number
  bytes: number
  duration: number
  starts: number[]
}
export type Track = {
  parts?: number
  sections?: ArrayBuffer[]
  blob: Blob
  starts: number[]
  duration: number
  voice: string
}
export interface LibraryDB extends DBSchema {
  docs: { key: string; value: RecordInfo }
  originals: { key: string; value: { data: ArrayBuffer; type: string } }
  tracks: { key: string; value: Omit<Track, 'blob' | 'sections'> & { data: ArrayBuffer } }
  packs: { key: string; value: Record<string, number> }
  chunks: { key: string; value: ArrayBuffer }
  meta: { key: string; value: string }
}
export const db = openDB<LibraryDB>('doc-narrator', 2, {
  upgrade(database) {
    if (database.objectStoreNames.contains('docs')) {
      database.createObjectStore('chunks')
      return
    }
    for (const name of ['docs', 'originals', 'tracks', 'packs', 'meta', 'chunks'] as const)
      database.createObjectStore(name)
  },
})

export const keyFor = (pack: Pack) => pack + '-' + packs[pack].base.split('/').at(-2)
// Stream one IndexedDB chunk at a time into ONNX's input buffer. No second 92 MB Blob.
export async function voiceFiles(report: (phase: string) => void) {
  const database = await db,
    key = keyFor('voice')
  const files = await database.get('packs', key)
  if (!files) throw Error('Install Kokoro in Offline models first.')
  const result: Record<string, ArrayBuffer> = {}
  for (const [path, size] of packs.voice.files) {
    const name = String(path).split('/').pop()!
    const data = new Uint8Array(Number(size))
    let offset = 0
    for (let i = 0; i < files[name]; i++) {
      report('Loading voice · ' + (i + 1) + ' of ' + files[name])
      const bytes = await database.get('chunks', key + '/' + name + '/' + i)
      if (!bytes) break
      data.set(new Uint8Array(bytes), offset)
      offset += bytes.byteLength
    }
    if (offset !== data.length) throw Error('Incomplete voice pack. Reinstall Kokoro.')
    result[name] = data.buffer
  }
  return result
}
export async function model(pack: Pack) {
  const database = await db
  const key = keyFor(pack)
  const files = await database.get('packs', key)
  if (!files) throw Error('Install ' + packs[pack].name + ' in Offline models first.')
  const result: Record<string, Blob> = {}
  for (const [name, count] of Object.entries(files)) {
    const pieces: Blob[] = []
    for (let n = 0; n < count; n++) {
      const chunk = await database.get('chunks', key + '/' + name + '/' + n)
      if (!chunk) throw Error('Incomplete model. Remove and reinstall the pack.')
      pieces.push(new Blob([chunk]))
    }
    result[name] = new Blob(pieces)
  }
  return result
}
export async function removePack(pack: Pack) {
  const idb = await db,
    key = keyFor(pack)
  const tx = idb.transaction(['packs', 'chunks'], 'readwrite')
  await Promise.all([
    tx.objectStore('packs').delete(key),
    tx.objectStore('chunks').delete(IDBKeyRange.bound(key + '/', key + '/\uffff')),
    tx.done,
  ])
}
export function bytesFor(pack: Pack) {
  return packs[pack].files.reduce((n, file) => n + Number(file[1]), 0)
}
export async function install(pack: Pack, progress: (p: number) => void, signal: AbortSignal) {
  const files: Record<string, number> = {}
  const database = await db,
    key = keyFor(pack)
  await removePack(pack)
  try {
    let received = 0
    const total = bytesFor(pack)
    for (const [path, size, expected] of packs[pack].files) {
      const name = String(path).split('/').pop()!
      const response = await fetch('/models/' + name, { signal, cache: 'no-store' })
      if (!response.ok || !response.body)
        throw Error('Model unavailable. Connect to the app host and try again.')
      const reader = response.body.getReader()
      // WebKit can refuse Blob values. Store bounded byte arrays and only publish a complete manifest.
      const batch = 4 * 1024 * 1024
      let buffer = new Uint8Array(batch),
        offset = 0,
        n = 0
      async function flush() {
        await database.put('chunks', buffer.slice(0, offset).buffer, key + '/' + name + '/' + n++)
        offset = 0
      }
      const hash = sha256.create()
      let bytes = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.length
        if (bytes > Number(size)) {
          await reader.cancel()
          throw Error('Unexpected model size. Please check the app host.')
        }
        hash.update(value)
        for (let i = 0; i < value.length;) {
          const length = Math.min(batch - offset, value.length - i)
          buffer.set(value.subarray(i, i + length), offset)
          offset += length
          i += length
          if (offset === batch) await flush()
        }
        received += value.length
        progress(received / total)
      }
      if (bytes !== size || bytesToHex(hash.digest()) !== expected)
        throw Error('Incomplete download. Reconnect to the app host and try again.')
      if (offset) await flush()
      files[name] = n
    }
    signal.throwIfAborted()
    await database.put('packs', files, key)
  } catch (e) {
    await removePack(pack)
    throw e
  }
}
export function fileSize(bytes: number) {
  if (bytes < 1000) return bytes + ' B'
  const power = Math.min(4, Math.floor(Math.log10(bytes) / 3))
  return Number((bytes / 1000 ** power).toFixed(1)) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][power]
}

export async function libraryDocs() {
  const database = await db
  const docs = await database.getAll('docs')
  // Only look up large legacy payloads once, one record at a time.
  for (const d of docs) {
    const name = d.sourceName || d.title
    const epub = isEpub(name)
    if (d.kind === 'File' && (epub ? !d.epubUnreadable : !d.wordUnreadable && isWord(name))) {
      // Upgrade a previously stored copy in place. Preserve its ID, original bytes and user edits.
      try {
        const file = await original(d.id)
        if (!file) continue
        const book = epub
          ? await (await import('./epub')).readEpub(file).catch(() => undefined)
          : await (await import('./word')).wordParts(file).then(
              (parts) => ({ parts, title: '' }),
              () => undefined,
            )
        const tx = database.transaction('docs', 'readwrite')
        const current = await tx.store.get(d.id)
        if (current?.kind === 'File') {
          if (book) {
            current.kind = epub ? 'EPUB' : 'Word'
            current.parts = book.parts
            if (current.title === current.sourceName)
              current.title = book.title || current.title.replace(/\.(docx|epub)$/i, '')
          } else if (epub) current.epubUnreadable = true
          else current.wordUnreadable = true
          await tx.store.put(current, d.id)
        }
        await tx.done
        if (current) Object.assign(d, current)
      } catch {
        // Retry on a later launch if storage or the offline module was unavailable.
      }
    }
    const source = !d.starter && d.sourceBytes === undefined
    const audio = d.audioVoice && !d.recordings
    if (!source && !audio) continue
    const tx = database.transaction(['docs', 'originals', 'tracks'], 'readwrite')
    const current = await tx.objectStore('docs').get(d.id)
    if (!current) continue
    if (source) {
      const raw = await tx.objectStore('originals').get(d.id)
      if (raw) current.sourceBytes = raw instanceof Blob ? raw.size : raw.data.byteLength
    }
    // Retain the previous document-keyed MP3 in place, including on low-storage devices.
    if (current.audioVoice && !current.recordings) {
      if (current.audioBytes === undefined && !current.starter) {
        const old = await tx.objectStore('tracks').get(d.id)
        current.audioBytes = old?.data?.byteLength ?? (old as unknown as Track)?.blob?.size ?? 0
      }
      current.activeRecording = d.id
      current.recordings = [
        {
          id: d.id,
          voice: current.audioVoice,
          duration: current.duration ?? 0,
          bytes: current.audioBytes ?? 0,
          origin: current.starter ? 'Sample' : 'Earlier recording',
        },
      ]
    }
    await tx.objectStore('docs').put(current, d.id)
    await tx.done
    Object.assign(d, current)
  }
  return docs
}

export async function saveDoc(doc: RecordInfo) {
  const tx = (await db).transaction('docs', 'readwrite')
  // A playback position written while a new recording commits must not
  // restore stale track metadata from the in-memory reader.
  const saved = await tx.store.get(doc.id)
  if (saved)
    await tx.store.put(
      {
        ...doc,
        activeRecording: saved.activeRecording,
        recordings: saved.recordings,
        audioVoice: saved.audioVoice,
        audioBytes: saved.audioBytes,
        duration: saved.duration,
        offset: doc.activeRecording === saved.activeRecording ? doc.offset : saved.offset,
      },
      doc.id,
    )
  await tx.done
}

export type Imported = { doc: RecordInfo; source?: Blob; transfer?: import('./transfer').Incoming }
export async function saveImports(items: Imported[]) {
  const originals = await Promise.all(
    items.map(async ({ doc, source }) => {
      if (!source) return
      doc.sourceBytes = source.size
      if (source instanceof File) doc.sourceName = source.name
      return { data: await source.arrayBuffer(), type: source.type }
    }),
  )
  // A quota error must not leave an invisible partial batch in the library.
  const tx = (await db).transaction(['docs', 'originals'], 'readwrite')
  const writes: Promise<unknown>[] = [tx.done]
  items.forEach(({ doc }, index) => {
    writes.push(tx.objectStore('docs').add(doc, doc.id))
    const raw = originals[index]
    if (raw) writes.push(tx.objectStore('originals').add(raw, doc.id))
  })
  // Signal the commit before navigation can discard a just-saved edit.
  tx.commit?.()
  await Promise.all(writes)
}
function audioRange(key: string) {
  const prefix = 'mac-audio/' + key + '/'
  return IDBKeyRange.bound(prefix, prefix + '\uffff')
}
export const draftKey = 'localRecording-v1'
export const draftRange = () => IDBKeyRange.bound(draftKey + '/', draftKey + '/\uffff')
export async function dropDoc(id: string) {
  const tx = (await db).transaction(['docs', 'tracks', 'originals', 'chunks', 'meta'], 'readwrite')
  const raw = await tx.objectStore('meta').get(draftKey)
  if (raw && JSON.parse(raw).docId === id) {
    await tx.objectStore('meta').delete(draftKey)
    await tx.objectStore('chunks').delete(draftRange())
  }
  await Promise.all([
    tx.objectStore('meta').delete(macDraftKey(id)),
    tx.objectStore('chunks').delete(audioRange(id)),
    tx.objectStore('docs').delete(id),
    tx.objectStore('tracks').delete(id),
    tx.objectStore('tracks').delete(IDBKeyRange.bound(id + '/', id + '/\uffff')),
    tx.objectStore('originals').delete(id),
    tx.done,
  ])
}
export function seconds(d: RecordInfo) {
  return d.duration || (d.parts.reduce((n, p) => n + p.text.split(/\s+/).length, 0) * 60) / 155
}
export function clock(n: number) {
  const t = Math.max(0, Math.floor(n || 0))
  return (
    (t >= 3600 ? Math.floor(t / 3600) + ':' : '') +
    String(Math.floor(t / 60) % 60).padStart(t >= 3600 ? 2 : 1, '0') +
    ':' +
    String(t % 60).padStart(2, '0')
  )
}
export function progressOf(d: RecordInfo) {
  if (!d.parts.length) return 0
  return d.finished ? 100 : Math.min(99, Math.round((100 * d.pos) / d.parts.length))
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}
export function audioState(recordings: Recording[], selected?: string) {
  const active = recordings.find((item) => item.id === selected)
  return {
    recordings,
    activeRecording: active?.id,
    audioVoice: active?.voice,
    duration: active?.duration,
    audioBytes: recordings.reduce((total, item) => total + item.bytes, 0),
  }
}

export async function addTrack(
  id: string,
  track: Track | MacDraft,
  remote: boolean,
  paper: boolean | undefined,
  signal: AbortSignal,
  select: () => boolean,
) {
  // WebKit may reject Blob values. Store bounded buffers atomically with the track.
  const sections = 'blob' in track ? track.sections : undefined
  const data = sections || !('blob' in track) ? new ArrayBuffer(0) : await track.blob.arrayBuffer()
  const database = await db
  signal.throwIfAborted()
  const tx = database.transaction(['docs', 'tracks', 'meta', 'chunks'], 'readwrite')
  const docs = tx.objectStore('docs')
  const doc = await docs.get(id)
  if (!doc) throw Error('The document was removed.')
  if ('id' in track) {
    const raw = await tx.objectStore('meta').get(macDraftKey(id))
    if (!raw || JSON.parse(raw).id !== track.id || track.starts.length !== doc.parts.length)
      throw Error('Recording changed.')
    await tx.objectStore('meta').delete(macDraftKey(id))
  }
  const item: Recording = {
    id: 'id' in track ? track.id : id + '/' + crypto.randomUUID(),
    voice: track.voice,
    bytes: 'id' in track ? track.bytes : track.blob.size,
    duration: track.duration,
    created: Date.now(),
    origin: remote ? 'Mac' : 'This device',
    paper,
  }
  const draft = await tx.objectStore('meta').get(draftKey)
  const changes = audioState([item, ...(doc.recordings || [])], select() ? item.id : doc.activeRecording)
  const patch =
    changes.activeRecording === doc.activeRecording ? changes : { ...changes, offset: undefined }
  // Publish the new bytes, list and selection together. Keep prior recordings on quota failure.
  const writes: Promise<unknown>[] = [
    tx.objectStore('tracks').add(
      {
        starts: track.starts,
        duration: track.duration,
        voice: track.voice,
        data,
        parts: 'id' in track ? track.parts : sections?.length,
      },
      item.id,
    ),
    ...(sections || []).map((bytes, index) =>
      tx.objectStore('chunks').add(bytes, 'mac-audio/' + item.id + '/' + index),
    ),
    docs.put({ ...doc, ...patch }, id),
    tx.done,
  ]
  if (draft && JSON.parse(draft).docId === id) {
    writes.push(tx.objectStore('meta').delete(draftKey), tx.objectStore('chunks').delete(draftRange()))
  }
  await Promise.all(writes)
  if ('blob' in track) delete track.sections
  return patch
}

export async function changeTrack(id: string, key: string | undefined, remove = false) {
  const tx = (await db).transaction(['docs', 'tracks', 'chunks'], 'readwrite')
  const docs = tx.objectStore('docs')
  const doc = await docs.get(id)
  if (!doc) throw Error('The document was removed.')
  const items = doc.recordings || []
  if (key && !items.some((item) => item.id === key)) throw Error('Recording unavailable.')
  if (remove && (!key || doc.starter)) throw Error('Cannot remove this recording.')
  const remaining = remove ? items.filter((item) => item.id !== key) : items
  const selected = remove ? (doc.activeRecording === key ? remaining[0]?.id : doc.activeRecording) : key
  const patch = {
    ...audioState(remaining, selected),
    ...(selected === doc.activeRecording ? {} : { offset: undefined }),
  }
  await Promise.all([
    remove && key && tx.objectStore('tracks').delete(key),
    remove && key && tx.objectStore('chunks').delete(audioRange(key)),
    docs.put({ ...doc, ...patch }, id),
    tx.done,
  ])
  return patch
}

export async function original(id: string) {
  const file = await (await db).get('originals', id)
  return file instanceof Blob ? file : file && new Blob([file.data], { type: file.type })
}
