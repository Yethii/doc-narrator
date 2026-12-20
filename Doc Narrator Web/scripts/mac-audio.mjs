import { randomInt } from 'node:crypto'
import { binary } from './fast-audio.mjs'
import { fork, spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { chmodSync, lstatSync, unlinkSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'

function forkSleepGuard(pid) {
  if (!pid) return
  const awake = spawn('/usr/bin/caffeinate', ['-i', '-w', String(pid)], { stdio: 'ignore' })
  awake.on('error', () => {})
  return awake
}

export function macAudio(root, local) {
  const remote = process.env.NARRATOR_ORIGIN
  if (remote && !/^https:\/\/[a-z0-9.-]+\.ts\.net:9443$/.test(remote))
    throw Error('Invalid private HTTPS origin.')
  const fast =
    existsSync(binary) && spawnSync(binary, ['--check'], { input: '[]', timeout: 5000 }).status === 0
  const folder = join(root, 'models')
  let enabled = process.platform === 'darwin' && existsSync(join(folder, 'model_quantized.onnx'))
  try {
    createRequire(import.meta.url).resolve('onnxruntime-node')
  } catch {
    enabled = false
  }
  const code = remote ? String(randomInt(10000000, 100000000)) : ''
  let failures = [],
    current
  function clear(job) {
    if (current !== job) return
    clearTimeout(job.timer)
    job.child?.kill()
    current = undefined
  }
  function expire(job, ms) {
    clearTimeout(job.timer)
    job.timer = setTimeout(() => clear(job), ms)
    job.timer.unref()
  }
  function start(id, lines, voice) {
    const child = fork(new URL('./mac-worker.mjs', import.meta.url), [], {
      serialization: 'advanced',
      stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    })
    if (process.platform === 'darwin') {
      const awake = forkSleepGuard(child.pid)
      child.once('exit', () => awake?.kill())
    }
    const job = { id, child, completed: 0, started: Date.now() }
    current = job
    expire(job, 120000)
    child.on('message', (m) => {
      if (current !== job) return
      if (m.track) {
        job.track = m.track
        job.data = m.data
        expire(job, 3600000)
      } else {
        job.completed = m.completed
        expire(job, 120000)
      }
    })
    child.on('error', () => {
      job.failed = true
    })
    child.on('exit', () => {
      job.child = undefined
      if (current === job && !job.track) {
        job.failed = true
        expire(job, 60000)
      }
    })
    child.send({ lines, voice, folder }, (err) => {
      if (err) job.failed = true
    })
  }
  async function handle(req, res) {
    const json = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (!enabled) return json(404, { error: 'Mac narration unavailable.' })
    if (req.method === 'GET') return json(200, { mac: true, pair: !!remote, fast })
    if (
      req.method !== 'POST' ||
      !(
        (req.headers.origin === local.origin && req.headers.host === local.host) ||
        (remote && req.headers.origin === remote)
      ) ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-doc-narrator'] !== '1'
    )
      return json(403, { error: 'Use the private Doc Narrator address.' })
    const tooLarge = () =>
      json(413, { error: 'Split this document into smaller sections for Mac narration.' })
    if (Number(req.headers['content-length']) > 2000000) return tooLarge()
    let body
    try {
      let size = 0
      const chunks = []
      for await (const chunk of req) {
        size += chunk.length
        if (size > 2000000) return tooLarge()
        chunks.push(chunk)
      }
      body = JSON.parse(Buffer.concat(chunks).toString())
    } catch {
      return json(400, { error: 'Could not read the request.' })
    }
    const { id, action, lines, voice, pin } = body || {}
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id))
      return json(400, { error: 'Invalid request.' })
    if (action === 'start') {
      failures = failures.filter((t) => Date.now() - t < 60000)
      if (failures.length >= 5)
        return json(429, { error: 'Wait a minute before trying the Mac code again.' })
      if (remote && pin !== code) {
        failures.push(Date.now())
        return json(403, { error: 'Enter the code shown on your Mac.' })
      }
      if (
        (!(fast && voice === 'mac_samantha') &&
          !['af_heart', 'am_michael', 'bf_emma', 'bm_george'].includes(voice)) ||
        !Array.isArray(lines) ||
        !lines.length ||
        lines.length > 15000 ||
        lines.some((l) => typeof l !== 'string' || l.length > 1000) ||
        lines.reduce((n, l) => n + l.length, 0) > 450000
      )
        return tooLarge()
      if (current && !current.failed)
        return json(409, { error: 'The Mac is busy. Finish or cancel the other recording first.' })
      if (current) clear(current)
      start(id, lines, voice)
      return json(202, { accepted: true })
    }
    const job = current
    if (!job || job.id !== id)
      return json(404, { error: 'Mac recording expired or the server restarted. Prepare again.' })
    if (action === 'cancel') {
      clear(job)
      return json(200, { removed: true })
    }
    if (job.failed)
      return json(500, { error: 'Mac synthesis failed. Check the model files on your Mac.' })
    if (action === 'audio' && job.data) {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': job.data.length })
      return res.end(job.data)
    }
    return json(200, { completed: job.completed, track: job.track, elapsed: Date.now() - job.started })
  }
  return {
    handle,
    announce() {
      if (!enabled || !remote) return
      // Only the Mac user's private temporary directory exposes the local code helper.
      const path = join(tmpdir(), 'doc-narrator-' + local.port + '.sock')
      if (lstatSync(path, { throwIfNoEntry: false })?.isSocket()) unlinkSync(path)
      const channel = createServer((socket) => {
        socket.on('error', () => {})
        socket.end(code)
      })
      channel.on('error', () => console.error('Code helper unavailable. Use the code in this window.'))
      channel.listen(path, () => chmodSync(path, 0o600))
      console.log('Prepare on Mac • enter this code on your phone: ' + code)
    },
  }
}
