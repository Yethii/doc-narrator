import type { RecordInfo, Track } from '../data/store'

const endpoint = '/api/narration'
const key = 'macRecording'
type Pending = { docId: string; id: string; voice: string; completed?: number }
const allowed =
  location.hostname === '127.0.0.1' ||
  (location.protocol === 'https:' && location.hostname.endsWith('.ts.net') && location.port === '9443')

export async function findMac() {
  if (!allowed) return
  try {
    const response = await fetch(endpoint, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) return
    const data = await response.json()
    if (data.mac === true) return { pair: !!data.pair, fast: !!data.fast }
  } catch {
    /* Offline reading and on-device preparation stay available. */
  }
}

export function pendingMac(): Pending | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || undefined
  } catch {
    return
  }
}
class JobError extends Error {}
async function request(id: string, action: string, params: object = {}, signal?: AbortSignal) {
  if (!allowed) throw new JobError('Open the app from your private Mac address.')
  const timeout = AbortSignal.timeout(action === 'audio' ? 180000 : 20000)
  const res = await fetch(endpoint, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json', 'X-Doc-Narrator': '1' },
    body: JSON.stringify({ id, action, ...params }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    if (!data.error) throw Error('Mac unavailable.')
    throw new JobError(data.error)
  }
  return res
}

export function clearMac(id: string) {
  if (pendingMac()?.id === id) localStorage.removeItem(key)
  void request(id, 'cancel').catch(() => {})
}

export async function onMac(
  doc: RecordInfo,
  lines: string[],
  voice: string,
  pin: string,
  signal: AbortSignal,
  report: (fraction: number, stage: string) => void,
  resume?: Pending,
  accepted?: () => void,
): Promise<Track> {
  const id = resume?.id || crypto.randomUUID()
  if (!resume) {
    report(0, 'Sending text to Mac')
    try {
      await request(id, 'start', { voice, pin, lines }, signal)
      signal.throwIfAborted()
      localStorage.setItem(key, JSON.stringify({ id, voice, docId: doc.id }))
    } catch (e) {
      if (e instanceof JobError) throw e
      clearMac(id)
      throw Error('Could not start. Check the Mac and Tailscale connection.')
    }
  }
  if (!resume) accepted?.()
  let high = resume?.completed || 0
  let fraction = high / doc.parts.length
  report(fraction, 'Mac · Processing in background')
  while (!signal.aborted) {
    try {
      const { completed, track } = await (await request(id, 'status', {}, signal)).json()
      signal.throwIfAborted()
      if (completed > high) {
        high = completed
        localStorage.setItem(key, JSON.stringify({ id, voice, docId: doc.id, completed: high }))
      }
      fraction = Math.min(1, high / doc.parts.length)
      if (track) {
        report(1, 'Saving MP3 from Mac')
        const blob = await (await request(id, 'audio', {}, signal)).blob()
        if (!blob.size || track.starts?.length !== doc.parts.length || track.voice !== voice)
          throw new JobError('Invalid Mac recording.')
        return { ...track, blob }
      }
      report(
        fraction,
        high
          ? 'Mac · ' + high + ' of ' + doc.parts.length + ' sentences'
          : 'Mac · Starting voice engine',
      )
    } catch (e) {
      if (e instanceof JobError) {
        clearMac(id)
        throw e
      }
      report(fraction, 'Waiting for Mac · Check connection')
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw Error('Canceled')
}
