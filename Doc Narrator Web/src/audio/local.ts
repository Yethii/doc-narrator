import { db, type Track, type RecordInfo, draftKey, draftRange } from '../data/store'
import { synth } from './voice'

type Draft = { docId: string; voice: string; paper: boolean; next: number; started: number }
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
  doc: RecordInfo,
  i: number,
  voice: string,
  signal: AbortSignal,
): Promise<Track> {
  const line = doc.parts[i].text
  if (
    active &&
    active.draft.docId === doc.id &&
    active.draft.voice === voice &&
    i < active.draft.next &&
    active.lines[i] === line
  ) {
    const bytes = await (await db).get('chunks', draftKey + '/' + i)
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
  const draft: Draft =
    previous && previous.docId === doc.id && previous.voice === voice && previous.paper === paper
      ? previous
      : { docId: doc.id, voice, paper, next: 0, started: Date.now() }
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
    let size = 0
    for (const [i, line] of lines.entries()) {
      signal.throwIfAborted()
      starts.push(size / 10000)
      if (!line) continue
      const bytes = await database.get('chunks', key(i))
      if (!bytes?.byteLength) throw Error('Missing saved sentence ' + (i + 1) + '.')
      size += bytes.byteLength
      parts.push(new Blob([bytes]))
    }
    return { voice, starts, duration: size / 10000, blob: new Blob(parts, { type: 'audio/mpeg' }) }
  } finally {
    if (active === source) active = undefined
  }
}
