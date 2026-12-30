import nacl from 'tweetnacl'
import { db, type RecordInfo, type Track, type MacDraft } from '../data/store'

import { macDraft, saveSection } from './macDraft'

type Checkpoint = { id: string; hash: string; offset: number; base: number }
const deviceKey = 'kokoro-pair-v1'
const secretKey = (id: string) => 'kokoro-job/' + id
function encode(data: Uint8Array) {
  let raw = ''
  for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192))
  return btoa(raw)
}
function decode(data: string) {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
}

const endpoint = '/api/narration'
const key = 'macRecording'
type Pending = {
  docId: string
  id: string
  voice: string
  paper?: boolean
  completed?: number
  checkpoint?: Checkpoint
}
const allowed =
  location.hostname === '127.0.0.1' ||
  (location.protocol === 'https:' && location.hostname.endsWith('.ts.net') && location.port === '9443')

export async function findMac() {
  if (!allowed) return
  try {
    const data = await (await request('', 'check')).json()
    if (data.engine === 'kokoro-mlx-bf16') return { pair: !!data.pair }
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
  const credential = await (await db).get('meta', deviceKey)
  const timeout = AbortSignal.timeout(action === 'audio' ? 180000 : 20000)
  const res = await fetch(endpoint, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials: 'omit',
    referrerPolicy: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Doc-Narrator': '2',
      ...(credential ? { Authorization: 'Bearer ' + credential } : {}),
    },
    body: JSON.stringify({ id, action, ...params }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    if (!data.error) throw Error('Mac unavailable.')
    throw new JobError(data.error)
  }
  return res
}

export async function pairMac(pin: string) {
  const result = await (await request('', 'pair', { pin })).json()
  if (!/^[a-f0-9]{64}$/.test(result.credential)) throw new JobError('Pairing failed.')
  await (await db).put('meta', result.credential, deviceKey)
}

export async function forgetMac() {
  await request('', 'forget')
  await (await db).delete('meta', deviceKey)
}
export function clearMac(id: string) {
  void db.then((database) => database.delete('meta', secretKey(id))).catch(() => {})
  if (pendingMac()?.id === id) localStorage.removeItem(key)
  void request(id, 'cancel').catch(() => {})
}

export async function onMac(
  doc: RecordInfo,
  lines: string[],
  voice: string,
  paper: boolean,
  signal: AbortSignal,
  report: (fraction: number, stage: string) => void,
  resume?: Pending,
  accepted?: () => void,
): Promise<Track | MacDraft> {
  const database = await db
  let id = resume?.id || ''
  let checkpoint = resume?.checkpoint
  let draft = await macDraft(doc.id)
  // All sections have already been verified and committed. Publishing the
  // original take needs neither the current dictionary nor a live Mac.
  if (
    draft &&
    draft.starts.length === doc.parts.length &&
    draft.voice === voice &&
    draft.paper === paper &&
    (!resume || checkpoint?.id === draft.id)
  )
    return draft
  if (!resume) {
    try {
      const chars = lines.reduce((n, t) => n + t.length, 0)
      const multipart = lines.length > 2000 || chars > 50000
      if (lines.length > 100000 || chars > 2000000)
        throw new JobError(
          'Mac narration supports up to 100,000 sentences and 2 million characters per recording.',
        )
      if (lines.some((t) => t.length > 1000))
        throw new JobError(
          'A spoken sentence exceeds 1,000 characters. Check pronunciation replacements.',
        )
      const hash = encode(
        new Uint8Array(
          await crypto.subtle.digest(
            'SHA-256',
            new TextEncoder().encode(JSON.stringify([lines, voice, paper])),
          ),
        ),
      )
      if (draft && draft.hash !== hash)
        throw new JobError(
          'Use the original voice, paper settings and pronunciations or discard the unfinished Mac audio first.',
        )
      const offset = draft?.starts.length || 0
      const fraction = offset / lines.length
      report(fraction, 'Starting private Kokoro worker')
      const opened = await (await request('', 'open', { language: voice[0] }, signal)).json()
      id = opened.id
      if (opened.checkpoints && (multipart || lines.length >= 20 || chars >= 1000 || draft))
        checkpoint = {
          id: draft?.id || doc.id + '/' + crypto.randomUUID(),
          hash,
          offset,
          base: draft?.parts || 0,
        }
      if (draft && !checkpoint) throw new JobError('Update the Mac host to resume this recording.')
      const encoded = new TextEncoder().encode(
        JSON.stringify({
          lines: lines.slice(offset),
          voice,
          ...(checkpoint
            ? { multipart: true, checkpoints: true }
            : multipart
              ? { multipart: true }
              : {}),
        }),
      )
      if (encoded.length > 7999960) throw new JobError('Mac narration text exceeds 8 MB.')
      const pair = nacl.box.keyPair(),
        nonce = nacl.randomBytes(nacl.box.nonceLength)
      const encrypted = nacl.box(encoded, nonce, decode(opened.publicKey), pair.secretKey)
      const payload = new Uint8Array(32 + nonce.length + encrypted.length)
      payload.set(pair.publicKey)
      payload.set(nonce, 32)
      payload.set(encrypted, 32 + nonce.length)
      await database.put(
        'meta',
        JSON.stringify({ secret: encode(pair.secretKey), peer: opened.publicKey }),
        secretKey(id),
      )
      report(fraction, 'Sending encrypted text')
      await request(id, 'start', { box: encode(payload) }, signal)
      signal.throwIfAborted()
      localStorage.setItem(key, JSON.stringify({ id, voice, paper, checkpoint, docId: doc.id }))
    } catch (e) {
      if (id) clearMac(id)
      if (e instanceof JobError) throw e
      throw Error('Could not start. Check the Mac and Tailscale connection.')
    }
  }
  if (!resume) accepted?.()
  if (checkpoint) {
    draft ??= {
      id: checkpoint.id,
      hash: checkpoint.hash,
      voice,
      paper,
      parts: 0,
      starts: [],
      bytes: 0,
      duration: 0,
    }
    if (draft.id !== checkpoint.id || draft.parts < checkpoint.base) {
      clearMac(id)
      throw new JobError('The unfinished recording was removed.')
    }
  }
  const offset = checkpoint?.offset || 0
  let high = Math.max(resume?.completed || 0, offset)
  let acknowledged = 0
  let fraction = high / doc.parts.length
  report(fraction, 'Mac · Processing in background')
  while (!signal.aborted) {
    try {
      if (checkpoint && draft?.starts.length === doc.parts.length) return draft
      const {
        completed: generated,
        ready,
        available,
        failed,
      } = await (await request(id, 'status', checkpoint ? { checkpoints: true } : {}, signal)).json()
      const completed = generated + offset
      signal.throwIfAborted()
      if (completed > high) {
        high = completed
        localStorage.setItem(
          key,
          JSON.stringify({ id, voice, paper, checkpoint, docId: doc.id, completed: high }),
        )
      }
      fraction = Math.min(1, high / doc.parts.length)
      if (checkpoint && draft) {
        const local = await database.get('meta', secretKey(id))
        if (!local) throw new JobError('The recording key is missing.')
        const { secret, peer } = JSON.parse(local)
        let part = draft.parts - checkpoint.base
        while (part < available) {
          report(
            fraction,
            'Downloading section ' +
              (part + 1) +
              ' of ' +
              available +
              ' · ' +
              draft.starts.length +
              ' sentences saved',
          )
          const data = new Uint8Array(await (await request(id, 'audio', { part }, signal)).arrayBuffer())
          const plain = nacl.box.open(
            data.subarray(24),
            data.subarray(0, 24),
            decode(peer),
            decode(secret),
          )
          if (!plain) throw new JobError('Could not verify the Mac section.')
          // Retry the same decrypted section locally. Do not acknowledge it or
          // extend the host's pickup window by downloading it repeatedly.
          for (;;) {
            signal.throwIfAborted()
            try {
              draft = await saveSection(doc.id, draft, part, plain, doc.parts.length, signal)
              break
            } catch (error) {
              if (
                !(error instanceof DOMException) ||
                !['QuotaExceededError', 'AbortError', 'UnknownError'].includes(error.name)
              )
                throw new JobError('Could not save the next section on this device.')
              report(
                fraction,
                error.name === 'QuotaExceededError'
                  ? 'Storage full · Free space on this device · Retrying'
                  : 'Device save interrupted · Retrying',
              )
              await new Promise((resolve) => setTimeout(resolve, 5000))
            }
          }
          part++
          report(fraction, 'Saved through sentence ' + draft.starts.length + ' on this device')
          await request(id, 'ack', { through: part - 1 }, signal)
          acknowledged = part
        }
        if (part > acknowledged) {
          await request(id, 'ack', { through: part - 1 }, signal)
          acknowledged = part
        }
        if (draft.starts.length === doc.parts.length) return draft
        if (failed || ready) throw new JobError('Mac stopped before the end.')
      } else if (ready) {
        report(1, 'Downloading encrypted Mac recording')
        const sealed = new Uint8Array(await (await request(id, 'audio', {}, signal)).arrayBuffer())
        const local = await database.get('meta', secretKey(id))
        if (!local) throw new JobError('This browser no longer has the recording key.')
        try {
          const { secret, peer } = JSON.parse(local)
          const plain = nacl.box.open(
            sealed.subarray(24),
            sealed.subarray(0, 24),
            decode(peer),
            decode(secret),
          )
          if (!plain) throw Error()
          const end = 4 + new DataView(plain.buffer, plain.byteOffset, plain.byteLength).getUint32(0)
          const track = JSON.parse(new TextDecoder().decode(plain.subarray(4, end)))
          if (track.starts?.length !== doc.parts.length || track.voice !== voice) throw Error()
          if (track.parts) {
            if (
              end !== plain.length ||
              !Number.isInteger(track.parts) ||
              track.parts < 1 ||
              track.parts > 512
            )
              throw Error()
            const sections: ArrayBuffer[] = []
            for (let part = 0; part < track.parts; part++) {
              report(1, 'Downloading Mac audio · ' + (part + 1) + ' of ' + track.parts)
              const data = new Uint8Array(
                await (await request(id, 'audio', { part }, signal)).arrayBuffer(),
              )
              const bytes = nacl.box.open(
                data.subarray(24),
                data.subarray(0, 24),
                decode(peer),
                decode(secret),
              )
              if (
                !bytes ||
                bytes.length <= 4 ||
                new DataView(bytes.buffer, bytes.byteOffset, bytes.length).getUint32(0) !== part
              )
                throw new JobError('Could not verify the Mac audio section.')
              sections.push(bytes.slice(4).buffer)
            }
            return { ...track, sections, blob: new Blob(sections, { type: 'audio/mpeg' }) }
          }
          if (end >= plain.length) throw Error()
          return {
            ...track,
            blob: new Blob([plain.subarray(end) as Uint8Array<ArrayBuffer>], { type: 'audio/mpeg' }),
          }
        } catch (e) {
          if (e instanceof JobError || e instanceof TypeError || e instanceof DOMException) throw e
          throw new JobError('Could not verify the Mac recording.')
        }
      }
      report(
        fraction,
        high >= doc.parts.length
          ? 'Mac finished speaking · Waiting for the recording'
          : high
            ? 'Mac · ' +
              high +
              ' of ' +
              doc.parts.length +
              ' sentences' +
              (draft?.parts ? ' · ' + draft.starts.length + ' saved' : '')
            : 'Mac · Loading Kokoro 82M',
      )
    } catch (e) {
      if (e instanceof JobError) {
        clearMac(id)
        if (draft?.parts) {
          if (draft.starts.length === doc.parts.length) return draft
          throw new JobError(
            e.message + ' Saved through sentence ' + draft.starts.length + '. Resume in Process on Mac.',
          )
        }
        throw e
      }
      report(fraction, 'Waiting for Mac · Check connection')
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw Error('Canceled')
}
