import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { Zip, ZipPassThrough } from 'fflate'
import { trackFor } from '../audio/player'
import { importFile } from './parse'
import {
  audioState,
  db,
  draftKey,
  macDraftKey,
  original,
  type RecordInfo,
  type Recording,
} from './store'

const chunk = 2 ** 21
const names = ['DocNarrator/source', 'DocNarrator/recording.mp3', 'DocNarrator/info.json']
const enc = new TextEncoder(),
  dec = new TextDecoder()
const invalid = () => Error('Incomplete or incompatible Doc Narrator transfer. Send a fresh copy.')
async function hash(blob: Blob, consume?: (bytes: Uint8Array, last: boolean) => void) {
  const state = sha256.create()
  for (let offset = 0; offset < blob.size; offset += chunk) {
    const bytes = new Uint8Array(await blob.slice(offset, offset + chunk).arrayBuffer())
    state.update(bytes)
    consume?.(bytes, offset + chunk >= blob.size)
  }
  return bytesToHex(state.digest())
}
const cues = (d: RecordInfo) =>
  bytesToHex(sha256(enc.encode(JSON.stringify(d.parts.map((p) => p.text)))))
export async function makeTransfer(
  doc: RecordInfo,
  recording: Recording,
  progress: (msg: string) => void,
) {
  const source = await original(doc.id)
  if (!source?.size) throw Error('Original document unavailable.')
  if (source.size > 256 * 2 ** 20 || recording.bytes > 2 ** 30)
    throw Error('Transfers support documents up to 256 MiB and audio up to 1 GiB.')
  const track = await trackFor(doc, recording.id)
  if (!track?.blob.size || track.starts.length !== doc.parts.length)
    throw Error('Recording unavailable.')
  const pieces: BlobPart[] = []
  const zip = new Zip((error, data) => {
    if (error) throw error
    pieces.push(new Blob([data as Uint8Array<ArrayBuffer>]))
  })
  async function entry(index: number, data: Blob) {
    const stream = new ZipPassThrough(names[index])
    zip.add(stream)
    let done = 0
    return hash(data, (bytes, last) => {
      stream.push(bytes, last)
      done += bytes.length
      if (index === 1) progress('Packing recording · ' + Math.floor((100 * done) / data.size) + '%')
    })
  }
  const sourceHash = await entry(0, source),
    audioHash = await entry(1, track.blob)
  const { title, kind, pos, marks, finished } = doc
  const name =
    doc.sourceName ||
    (kind === 'Markdown' ? 'document.md' : kind === 'Article' ? 'document.html' : 'document.txt')
  const info = {
    version: 1,
    sourceHash,
    audioHash,
    title,
    name,
    type: source.type,
    kind,
    pos,
    marks,
    finished,
    cues: cues(doc),
    offset: doc.activeRecording === recording.id ? doc.offset : undefined,
    voice: track.voice,
    duration: track.duration,
    starts: track.starts,
    paper: recording.paper,
  }
  const meta = new Blob([JSON.stringify(info)])
  if (meta.size > 16 * 2 ** 20) throw Error('Too many bookmarks or sentences to transfer.')
  await entry(2, meta)
  zip.end()
  return new File(
    pieces,
    (title.replace(/[^\p{L}\p{N} _.-]+/gu, '_').slice(0, 80) || 'Document') + '.narrator.zip',
    { type: 'application/zip' },
  )
}

// Read only the three stored entries we write. No decompression, paths or ZIP extraction.
export async function isTransfer(file: File) {
  if (/\.narrator(?:[ (]\d+\)?)?\.zip$/i.test(file.name)) return true
  return dec.decode(await file.slice(30, 30 + names[0].length).arrayBuffer()) === names[0]
}
async function entries(file: File) {
  if (file.size < 200 || file.size > 2 ** 31) throw invalid()
  const tail = new DataView(await file.slice(-22).arrayBuffer())
  const central = tail.getUint32(16, true)
  if (
    tail.getUint32(0, true) !== 0x06054b50 ||
    tail.getUint16(10, true) !== 3 ||
    file.size - central > 1024 ||
    central >= file.size - 22
  )
    throw invalid()
  const dir = new DataView(await file.slice(central, -22).arrayBuffer())
  const blobs: Blob[] = []
  let at = 0,
    offset = 0
  for (const name of names) {
    if (
      at + 46 + name.length > dir.byteLength ||
      dir.getUint32(at, true) !== 0x02014b50 ||
      dir.getUint16(at + 10, true) !== 0 ||
      dir.getUint32(at + 42, true) !== offset ||
      dir.getUint16(at + 28, true) !== name.length ||
      dec.decode(new Uint8Array(dir.buffer, at + 46, name.length)) !== name
    )
      throw invalid()
    const size = dir.getUint32(at + 20, true)
    const start = offset + 30 + name.length
    if (
      !size ||
      start + size + 16 > central ||
      dec.decode(await file.slice(offset + 30, start).arrayBuffer()) !== name
    )
      throw invalid()
    blobs.push(file.slice(start, start + size))
    offset = start + size + 16
    at += 46 + name.length
  }
  if (
    offset !== central ||
    blobs[0].size > 256 * 2 ** 20 ||
    blobs[1].size > 2 ** 30 ||
    blobs[2].size > 16 * 2 ** 20
  )
    throw invalid()
  return blobs
}
export type Incoming = {
  doc: RecordInfo
  source: File
  audio: Blob
  audioHash: string
  sourceHash: string
  starts: number[]
  duration: number
  voice: string
  paper?: boolean
}
export async function readTransfer(file: File, update?: (text: string) => void): Promise<Incoming> {
  const [raw, audio, meta] = await entries(file)
  const m = JSON.parse(await meta.text())
  if (
    m?.version !== 1 ||
    typeof m.name !== 'string' ||
    /[\\/\0]/.test(m.name) ||
    typeof m.title !== 'string' ||
    !m.title.trim() ||
    typeof m.type !== 'string' ||
    typeof m.voice !== 'string' ||
    m.voice.length > 100 ||
    !Number.isFinite(m.duration) ||
    m.duration <= 0 ||
    !Array.isArray(m.starts) ||
    !Array.isArray(m.marks)
  )
    throw invalid()
  update?.('Verifying document and audio…')
  if ((await hash(raw)) !== m.sourceHash || (await hash(audio)) !== m.audioHash) throw invalid()
  const source = new File([raw], m.name, { type: m.type })
  const { doc } = await importFile(source, update)
  const validIndex = (i: number) => Number.isInteger(i) && i >= 0 && i < doc.parts.length
  if (
    doc.kind === 'File' ||
    doc.kind !== m.kind ||
    cues(doc) !== m.cues ||
    !validIndex(m.pos) ||
    m.starts.length !== doc.parts.length ||
    m.starts.some(
      (t: number, i: number) =>
        !Number.isFinite(t) || t < 0 || t > m.duration || (i && t < m.starts[i - 1]),
    ) ||
    m.marks.some(
      (b: { index: number; note: string }) => !b || !validIndex(b.index) || typeof b.note !== 'string',
    )
  )
    throw invalid()
  Object.assign(doc, {
    title: m.title,
    sourceName: m.name,
    sourceBytes: raw.size,
    pos: m.pos,
    finished: m.finished === true,
    offset: Number.isFinite(m.offset) && m.offset >= 0 && m.offset <= m.duration ? m.offset : undefined,
    marks: m.marks.map(({ index, note }: { index: number; note: string }) => ({ index, note })),
  })
  return {
    doc,
    source,
    audio,
    audioHash: m.audioHash,
    sourceHash: m.sourceHash,
    starts: m.starts,
    duration: m.duration,
    voice: m.voice,
    paper: m.paper === true,
  }
}

export async function matches(incoming: Incoming, docs: RecordInfo[]) {
  const found = []
  for (const doc of docs) {
    if (doc.starter) continue
    const sameName = doc.title === incoming.doc.title || doc.sourceName === incoming.source.name
    let same = false
    if (doc.sourceBytes === incoming.source.size) {
      const source = await original(doc.id)
      same = !!source && (await hash(source)) === incoming.sourceHash
    }
    if (!same && !sameName) continue
    const compatible = same && cues(doc) === cues(incoming.doc)
    const identical: string[] = []
    for (const rec of compatible ? doc.recordings || [] : []) {
      if (rec.bytes !== incoming.audio.size) continue
      const track = await trackFor(doc, rec.id)
      if (track && (await hash(track.blob)) === incoming.audioHash) identical.push(rec.id)
    }
    found.push({ doc, same, compatible, identical })
  }
  return found.sort((a, b) => Number(b.same) - Number(a.same))
}
export type Match = Awaited<ReturnType<typeof matches>>[number]

// A killed tab releases its lock. The next launch can then safely clean up
// uncommitted buffers without touching another tab's in-progress transfer.
const journal = 'incoming-audio/'
const range = (key: string) =>
  IDBKeyRange.bound('mac-audio/' + key + '/', 'mac-audio/' + key + '/\uffff')
async function cleanup(key: string) {
  const tx = (await db).transaction(['meta', 'chunks'], 'readwrite')
  if (await tx.objectStore('meta').get(journal + key)) {
    await Promise.all([
      tx.objectStore('chunks').delete(range(key)),
      tx.objectStore('meta').delete(journal + key),
      tx.done,
    ])
  }
}
export async function recoverTransfers() {
  if (!navigator.locks) return
  const keys = await (await db).getAllKeys('meta', IDBKeyRange.bound(journal, journal + '\uffff'))
  for (const k of keys)
    await navigator.locks.request(k, { ifAvailable: true }, async (lock) => {
      if (lock) await cleanup(k.slice(journal.length))
    })
}
export async function installTransfer(
  input: Incoming,
  match: Match | undefined,
  replaceDoc: boolean,
  choice: string,
) {
  const key = (match?.doc.id || input.doc.id) + '/' + crypto.randomUUID()
  const run = () => commitTransfer(key, input, match, replaceDoc, choice)
  return navigator.locks ? navigator.locks.request(journal + key, run) : run()
}
async function commitTransfer(
  key: string,
  input: Incoming,
  match: Match | undefined,
  replaceDoc: boolean,
  choice: string,
) {
  const database = await db
  const old = match?.doc
  const id = old?.id || input.doc.id
  const compatible = !!match?.compatible
  if (old && !compatible && !replaceDoc) throw Error('Select a document to replace.')
  const tracks = old?.recordings || []
  const reuse = compatible && choice === 'reuse' ? match?.identical[0] : undefined
  const skip = compatible && choice === 'skip'
  const write = !skip && !reuse
  const raw = !old || replaceDoc ? await input.source.arrayBuffer() : undefined
  let parts = 0
  try {
    // Stage bounded buffers under a new random key. Existing tracks remain playable until commit.
    if (write) await database.put('meta', 'staging', journal + key)
    if (write)
      for (let n = 0; n < input.audio.size; n += chunk)
        await database.put(
          'chunks',
          await input.audio.slice(n, n + chunk).arrayBuffer(),
          'mac-audio/' + key + '/' + parts++,
        )
    const tx = database.transaction(['docs', 'tracks', 'chunks', 'originals', 'meta'], 'readwrite')
    const docs = tx.objectStore('docs'),
      stored = await docs.get(id)
    if (
      !!stored !== !!old ||
      JSON.stringify(stored?.recordings) !== JSON.stringify(old?.recordings) ||
      (stored &&
        old &&
        (stored.created !== old.created || stored.title !== old.title || cues(stored) !== cues(old)))
    )
      throw Error('Library changed. Reopen the transfer.')
    if (
      stored &&
      !compatible &&
      ((await tx.objectStore('meta').get(macDraftKey(id))) ||
        JSON.parse((await tx.objectStore('meta').get(draftKey)) || 'null')?.docId === id)
    )
      throw Error('Finish or discard unfinished audio for this document first.')
    const remove = tracks.filter((r) => !compatible || r.id === choice)
    const list = tracks.filter((r) => !remove.includes(r))
    if (write)
      list.unshift({
        id: key,
        voice: input.voice,
        bytes: input.audio.size,
        duration: input.duration,
        created: Date.now(),
        origin: 'Transferred',
        paper: input.paper,
      })
    const active = skip ? stored?.activeRecording : reuse || key
    const doc: RecordInfo = {
      ...(stored && !replaceDoc ? stored : input.doc),
      id,
      ...audioState(list, active),
      last: Date.now(),
    }
    if (stored && compatible && replaceDoc) {
      doc.chat = stored.chat
      doc.favorite = stored.favorite
    }
    if ((!replaceDoc && stored?.activeRecording !== active) || (skip && replaceDoc))
      doc.offset = undefined
    try {
      const writes: Promise<unknown>[] = [tx.done]
      if (write) writes.push(tx.objectStore('meta').delete(journal + key))
      for (const r of remove) {
        writes.push(tx.objectStore('tracks').delete(r.id))
        if (r.id !== id) writes.push(tx.objectStore('chunks').delete(range(r.id)))
      }
      if (raw) writes.push(tx.objectStore('originals').put({ data: raw, type: input.source.type }, id))
      if (write)
        writes.push(
          tx.objectStore('tracks').add(
            {
              starts: input.starts,
              voice: input.voice,
              duration: input.duration,
              parts,
              data: new ArrayBuffer(0),
            },
            key,
          ),
        )
      writes.push(docs.put(doc, id))
      await Promise.all(writes)
      return doc
    } catch (error) {
      try {
        tx.abort()
      } catch {
        /* Already aborted. */
      }
      await tx.done.catch(() => {})
      throw error
    }
  } catch (e) {
    if (write) await cleanup(key)
    throw e
  }
}
