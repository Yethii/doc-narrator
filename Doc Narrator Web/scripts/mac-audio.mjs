import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:net'
import { chmodSync, existsSync, mkdirSync, writeFileSync, unlinkSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { available, home, runKokoro } from './kokoro.mjs'

const digest = (value) => createHash('sha256').update(value).digest('hex')
const lifetime = 24 * 60 * 60 * 1000
export function macAudio(_root, local) {
  const remote = process.env.NARRATOR_ORIGIN
  if (remote && !/^https:\/\/[a-z0-9.-]+\.ts\.net:9443$/.test(remote))
    throw Error('Invalid private origin')
  const origin = remote || local.origin
  const host = new URL(origin).host
  const enabled = !!Number(local.port) && available()
  const devices = join(home, 'paired', digest(origin))
  const ephemeral = randomBytes(32)
  const waiting = new Map()
  let challenge, current
  let failures = []
  function clear(job) {
    if (current === job) current = undefined
    else if (!waiting.delete(job.id)) return
    clearTimeout(job.timer)
    job.child?.kill()
    job.ready?.(false)
    job.data = undefined
    job.parts = []
  }
  function hold(job) {
    current = undefined
    job.until = Date.now() + lifetime
    waiting.set(job.id, job)
    expire(job, lifetime)
  }
  function expire(job, ms) {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => {
      // A stalled worker can still have completed, uncollected sections.
      // Let its close handler start the pickup window.
      if (job.child && job.submitted && job.parts.some(Boolean)) job.child.kill('SIGKILL')
      else clear(job)
    }, ms)
    job.timer.unref()
  }
  // The web host handles opaque bytes. The per-job secret never leaves the
  // sandboxed worker. Its only output is a public key, counts and ciphertext.
  function open(owner, lang) {
    const id = createHmac('sha256', ephemeral).update(owner).update(randomBytes(32)).digest('hex')
    const child = runKokoro(lang)
    const job = { parts: [], owner, id, child, completed: 0, submitted: false, failed: false }
    current = job
    expire(job, 45000)
    let buffer = Buffer.alloc(0),
      receiving = false,
      size = 0
    const fragments = []
    let part,
      offset = 0,
      total = 0
    child.stdio[3].on('data', (chunk) => {
      if (current !== job) return
      if (!receiving) {
        buffer = Buffer.concat([buffer, chunk])
        if (!job.publicKey) {
          if (buffer.length < 32) return
          job.publicKey = buffer.subarray(0, 32).toString('base64')
          buffer = buffer.subarray(32)
          job.ready(true)
        }
        while (part || buffer.length >= 4) {
          if (part) {
            const copied = buffer.copy(part, offset)
            offset += copied
            buffer = buffer.subarray(copied)
            if (offset < part.length) return
            job.parts.push(part)
            part = undefined
            offset = 0
            continue
          }
          const n = buffer.readUInt32BE()
          if (n === 0xfffffffe) {
            if (buffer.length < 8) return
            const length = buffer.readUInt32BE(4)
            total += length
            if (length <= 44 || length > 16000000 || total > 1074000000 || job.parts.length >= 8192)
              return child.kill()
            part = Buffer.alloc(length)
            buffer = buffer.subarray(8)
            continue
          }
          buffer = buffer.subarray(4)
          expire(job, 180000)
          if (n === 0xffffffff) {
            receiving = true
            break
          }
          job.completed = n
        }
        if (!receiving) return
        chunk = buffer
        buffer = Buffer.alloc(0)
      }
      size += chunk.length
      if (size > 128000000) child.kill()
      else fragments.push(chunk)
    })
    child.on('error', () => job.ready(false))
    child.once('close', (code) => {
      if (current !== job) return
      job.child = undefined
      if (code === 0 && receiving && size > 40 && size <= 128000000) {
        job.data = Buffer.concat(fragments)
        if (job.released && job.released === job.parts.length) clear(job)
        else hold(job)
      } else {
        job.failed = true
        if (job.parts.some(Boolean)) hold(job)
        else expire(job, 30000)
      }
      job.ready(false)
    })
    return new Promise((resolve) => {
      job.ready = (ok) => resolve(ok ? job : null)
    })
  }
  async function handle(req, res) {
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const error = (status, error) => json(status, { error })
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!enabled) return error(503, 'The local Kokoro engine is unavailable.')
    if (
      req.method !== 'POST' ||
      req.headers.origin !== origin ||
      req.headers.host !== host ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-doc-narrator'] !== '2'
    )
      return error(403, 'Use the updated app at your private Mac address.')
    let body
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 10800000) return error(413, 'Mac input exceeds 8 MB.')
        chunks.push(chunk)
      }
      body = JSON.parse(Buffer.concat(chunks).toString())
    } catch {
      return error(400, 'Could not read request.')
    }
    const { action, id, pin } = body || {}
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1]
    const owner = token && digest(token)
    const file = owner && join(devices, owner)
    const paired = !!file && existsSync(file)
    if (action === 'check') return json(200, { mac: true, pair: !paired, engine: 'kokoro-mlx-bf16' })
    if (action === 'pair') {
      failures = failures.filter((t) => Date.now() - t < 60000)
      if (failures.length >= 5) return error(429, 'Wait a minute before pairing.')
      if (
        !challenge ||
        challenge.until <= Date.now() ||
        typeof pin !== 'string' ||
        !/^[0-9]{8}$/.test(pin) ||
        !timingSafeEqual(Buffer.from(pin), Buffer.from(challenge.code))
      ) {
        failures.push(Date.now())
        return error(403, 'Open Show Mac Code.command for a fresh one-time code.')
      }
      challenge = undefined
      const credential = randomBytes(32).toString('hex')
      writeFileSync(join(devices, digest(credential)), '', { mode: 0o600, flag: 'wx' })
      return json(200, { credential })
    }
    if (!paired) return error(401, 'Pair this installation with your Mac first.')
    // Check wall time too, since a sleeping Mac may delay timer callbacks.
    for (const held of waiting.values()) if (Date.now() >= held.until) clear(held)
    if (action === 'forget') {
      for (const held of waiting.values()) if (held.owner === owner) clear(held)
      if (current?.owner === owner) clear(current)
      unlinkSync(file)
      return json(200, { removed: true })
    }
    if (action === 'open') {
      if (current && !current.failed)
        return error(409, 'The Mac is busy. Finish or cancel the current recording first.')
      if (current) clear(current)
      // Bound the encrypted backlog without evicting an uncollected recording.
      let bytes = 0
      for (const held of waiting.values()) {
        bytes += held.data?.length || 0
        for (const section of held.parts) bytes += section?.length || 0
      }
      if (waiting.size >= 16 || bytes >= 1024 ** 3)
        return error(
          409,
          'Mac memory reserved for pickup is full. Reopen the app on the original device to collect audio.',
        )
      const job = await open(owner, body.language === 'b' ? 'b' : 'a')
      if (!job) return error(503, 'Could not start the private Kokoro worker.')
      return json(200, { id: job.id, publicKey: job.publicKey, checkpoints: true })
    }
    const job = current?.id === id ? current : waiting.get(id)
    if (!job || job.owner !== owner || id !== job.id)
      return error(404, 'Mac recording unavailable or expired. Prepare again.')
    if (action === 'cancel') {
      clear(job)
      return json(200, { removed: true })
    }
    if (action === 'status' && body.checkpoints === true)
      return json(200, {
        completed: job.completed,
        ready: !!job.data,
        failed: job.failed,
        available: job.parts.length,
      })
    if (
      action === 'ack' &&
      Number.isInteger(body.through) &&
      body.through >= 0 &&
      body.through < job.parts.length
    ) {
      for (let i = job.released || 0; i <= body.through; i++) job.parts[i] = undefined
      job.released = Math.max(job.released || 0, body.through + 1)
      if (job.data && job.released === job.parts.length) clear(job)
      return json(200, { saved: true })
    }
    if (job.failed && action !== 'audio') return error(500, 'Kokoro could not finish this recording.')
    if (action === 'start') {
      if (job.submitted || typeof body.box !== 'string') return error(400, 'Invalid recording request.')
      const sealed = Buffer.from(body.box, 'base64')
      if (sealed.length < 73 || sealed.length > 8000032) return error(413, 'Check the document size.')
      job.submitted = true
      expire(job, 180000)
      job.child.stdin.end(sealed)
      return json(202, { accepted: true })
    }
    if (action === 'status') return json(200, { completed: job.completed, ready: !!job.data })
    if (action === 'audio' && (job.data || Number.isInteger(body.part))) {
      const data =
        body.part === undefined ? job.data : Number.isInteger(body.part) && job.parts[body.part]
      if (!data) return error(400, 'Invalid recording part.')
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': data.length,
      })
      return res.end(data)
    }
    return error(400, 'Recording unavailable.')
  }
  function announce() {
    if (!enabled) return
    mkdirSync(devices, { mode: 0o700, recursive: true })
    const path = join(home, 'pair-' + local.port + '.sock')
    if (lstatSync(path, { throwIfNoEntry: false })?.isSocket()) unlinkSync(path)
    const server = createServer((socket) => {
      socket.on('error', () => {})
      challenge = { code: String(randomInt(10000000, 100000000)), until: Date.now() + 300000 }
      socket.end(challenge.code)
    })
    server.on('error', () => console.error('Local pairing helper unavailable.'))
    server.listen(path, () => chmodSync(path, 0o600))
  }
  return { handle, announce }
}
