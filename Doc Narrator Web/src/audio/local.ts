import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import { db, type Track, type RecordInfo, draftKey, draftRange } from '../data/store'
import { synth } from './voice'
import { recordingLines } from './paper'

type Draft = {
  docId: string
  voice: string
  paper: boolean
  textHash: string
  next: number
  started: number
}
export async function pendingLocal(): Promise<Draft | undefined> {
  const raw = await (await db).get('meta', draftKey)
  return (raw && JSON.parse(raw)) || undefined
}

export async function discardDraft(docId: string) {
  const tx = (await db).transaction(['chunks', 'meta'], 'readwrite')
  const raw = await tx.objectStore('meta').get(draftKey)
  if (raw && JSON.parse(raw).docId === docId) {
    await tx.objectStore('meta').delete(draftKey)
    await tx.objectStore('chunks').delete(draftRange())
  }
  await tx.done
}

// A recording can be well ahead of the reader. Reuse completed sentences
// even after a reload, but only for an exact voice and text match.
let active: { draft: Draft; lines: string[] } | undefined
export async function liveSentence(
  docId: string,
  i: number,
  line: string,
  voice: string,
  signal: AbortSignal,
): Promise<Track> {
  if (
    active &&
    active.draft.docId === docId &&
    active.draft.voice === voice &&
    i < active.draft.next &&
    active.lines[i] === line
  ) {
    const source = active
    const tx = (await db).transaction(['chunks', 'meta'])
    const raw = await tx.objectStore('meta').get(draftKey)
    const bytes =
      raw === JSON.stringify(source.draft) && (await tx.objectStore('chunks').get(draftKey + '/' + i))
    if (bytes)
      return {
        voice,
        starts: [0],
        duration: bytes.byteLength / 10000,
        blob: new Blob([bytes], { type: 'audio/mpeg' }),
      }
  }
  signal.throwIfAborted()
  return synth.sentence(voice, line, signal, true)
}

export async function localRecording(
  doc: RecordInfo,
  lines: string[],
  voice: string,
  paper: boolean,
  signal: AbortSignal,
  report: (done: number, stage: string) => void,
): Promise<Track> {
  const database = await db
  const previous = await pendingLocal()
  signal.throwIfAborted()
  // Older builds recorded the unmodified paper-filtered sentences. Adopt
  // their cursor only if those exact inputs are still being narrated.
  const textHash = bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(lines))))
  if (
    previous &&
    previous.textHash === undefined &&
    previous.docId === doc.id &&
    previous.voice === voice &&
    previous.paper === paper &&
    JSON.stringify(recordingLines(doc, paper)) === JSON.stringify(lines)
  ) {
    const tx = database.transaction('meta', 'readwrite')
    if ((await tx.store.get(draftKey)) !== JSON.stringify(previous))
      throw Error('The audio draft changed. Reopen the document to resume.')
    previous.textHash = textHash
    await tx.store.put(JSON.stringify(previous), draftKey)
    await tx.done
  }
  const draft: Draft =
    previous &&
    previous.docId === doc.id &&
    previous.voice === voice &&
    previous.paper === paper &&
    previous.textHash === textHash
      ? previous
      : { docId: doc.id, voice, paper, textHash, next: 0, started: Date.now() }
  if (draft !== previous) {
    const tx = database.transaction(['chunks', 'meta'], 'readwrite')
    await tx.objectStore('chunks').delete(draftRange())
    await tx.objectStore('meta').put(JSON.stringify(draft), draftKey)
    await tx.done
  }

  // Each segment is independently flushed CBR MP3 (80 kbps, no tags).
  // Commit bytes and cursor together. Skipped paper cues take zero time.
  const key = (i: number) => draftKey + '/' + i
  const source = (active = { draft, lines })
  try {
    while (draft.next < lines.length) {
      signal.throwIfAborted()
      const i = draft.next
      report(i / lines.length, 'Sentence ' + (i + 1) + ' of ' + lines.length)
      const bytes = lines[i]
        ? await (await synth.sentence(voice, lines[i], signal)).blob.arrayBuffer()
        : undefined
      signal.throwIfAborted()
      const tx = database.transaction(['chunks', 'meta'], 'readwrite')
      const meta = tx.objectStore('meta')
      if ((await meta.get(draftKey)) !== JSON.stringify(draft))
        throw Error('Preparation changed in another window.')
      if (bytes) await tx.objectStore('chunks').put(bytes, key(i))
      do {
        draft.next++
      } while (draft.next < lines.length && !lines[draft.next])
      await meta.put(JSON.stringify(draft), draftKey)
      await tx.done
    }
    report(1, 'Joining audio')
    const starts: number[] = [],
      parts: Blob[] = []
    const join = database.transaction(['chunks', 'meta'])
    if ((await join.objectStore('meta').get(draftKey)) !== JSON.stringify(draft))
      throw Error('Preparation changed in another window.')
    let size = 0
    for (const [i, line] of lines.entries()) {
      signal.throwIfAborted()
      starts.push(size / 10000)
      if (!line) continue
      const bytes = await join.objectStore('chunks').get(key(i))
      if (!bytes?.byteLength) throw Error('Missing saved sentence ' + (i + 1) + '.')
      size += bytes.byteLength
      parts.push(new Blob([bytes]))
    }
    return {
      voice,
      starts,
      duration: size / 10000,
      blob: new Blob(parts, { type: 'audio/mpeg' }),
    }
  } finally {
    if (active === source) active = undefined
  }
}
