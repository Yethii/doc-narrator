import { db, macDraftKey, type MacDraft } from '../data/store'

export async function macDraft(docId: string): Promise<MacDraft | undefined> {
  const raw = await (await db).get('meta', macDraftKey(docId))
  return raw ? JSON.parse(raw) : undefined
}

export async function discardMacDraft(docId: string, expected: string) {
  const tx = (await db).transaction(['chunks', 'meta'], 'readwrite')
  const raw = await tx.objectStore('meta').get(macDraftKey(docId))
  if (raw && JSON.parse(raw).id === expected) {
    const prefix = 'mac-audio/' + expected + '/'
    await Promise.all([
      tx.objectStore('chunks').delete(IDBKeyRange.bound(prefix, prefix + '\uffff')),
      tx.objectStore('meta').delete(macDraftKey(docId)),
      tx.done,
    ])
  }
}

export async function saveSection(
  docId: string,
  draft: MacDraft,
  index: number,
  plain: Uint8Array,
  count: number,
  signal: AbortSignal,
) {
  const end = 4 + new DataView(plain.buffer, plain.byteOffset, plain.length).getUint32(0)
  const section = JSON.parse(new TextDecoder().decode(plain.subarray(4, end)))
  const { starts, duration } = section
  if (
    end >= plain.length ||
    section.index !== index ||
    section.voice !== draft.voice ||
    !Array.isArray(starts) ||
    !starts.length ||
    draft.starts.length + starts.length > count ||
    duration !== (plain.length - end) / 10000 ||
    starts.some((t, i) => !Number.isFinite(t) || t < 0 || t > duration || (i && t < starts[i - 1]))
  )
    throw Error('Invalid Mac section.')
  const next: MacDraft = {
    ...draft,
    parts: draft.parts + 1,
    bytes: draft.bytes + plain.length - end,
    starts: draft.starts.concat(starts.map((t) => t + draft.duration)),
    duration: draft.duration + duration,
  }
  const database = await db
  signal.throwIfAborted()
  const tx = database.transaction(['docs', 'chunks', 'meta'], 'readwrite', { durability: 'strict' })
  const key = macDraftKey(docId)
  const current = await tx.objectStore('meta').get(key)
  if (
    !(await tx.objectStore('docs').getKey(docId)) ||
    (current
      ? JSON.parse(current).id !== draft.id || JSON.parse(current).parts !== draft.parts
      : draft.parts !== 0)
  )
    throw Error('Recording changed.')
  await Promise.all([
    tx.objectStore('chunks').add(plain.slice(end).buffer, 'mac-audio/' + draft.id + '/' + draft.parts),
    tx.objectStore('meta').put(JSON.stringify(next), key),
    tx.done,
  ])
  return next
}
