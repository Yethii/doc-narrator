// Isolated loopback host, real sandboxed worker, simulated passage of wall time.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import nacl from 'tweetnacl'
assert.equal(process.platform, 'darwin')
delete process.env.NARRATOR_ORIGIN
process.env.PORT = '4289'
const origin = 'http://127.0.0.1:4289'
const realNow = Date.now
let elapsed = 0
Date.now = () => realNow() + elapsed
await import('../scripts/serve.mjs')
await delay(500)
async function call(token, action, params = {}, status = 200) {
  const response = await fetch(origin + '/api/narration', {
    method: 'POST',
    headers: {
      Origin: origin,
      'content-type': 'application/json',
      'x-doc-narrator': '2',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify({ action, ...params }),
  })
  assert.equal(response.status, status)
  return response
}
async function pair() {
  const pin = (
    await promisify(execFile)(process.execPath, ['scripts/show-code.mjs', '4289'], {
      encoding: 'utf8',
    })
  ).stdout.match(/[0-9]{8}/)[0]
  return (await (await call('', 'pair', { pin })).json()).credential
}
async function generate(token) {
  const { id, publicKey } = await (await call(token, 'open', { language: 'a' })).json()
  const keys = nacl.box.keyPair(),
    nonce = nacl.randomBytes(24),
    peer = Buffer.from(publicKey, 'base64')
  const plain = Buffer.from(
    JSON.stringify({
      lines: ['One small boat.'],
      voice: 'af_heart',
      multipart: true,
      checkpoints: true,
    }),
  )
  const box = Buffer.concat([
    keys.publicKey,
    nonce,
    nacl.box(plain, nonce, peer, keys.secretKey),
  ]).toString('base64')
  await call(token, 'start', { id, box }, 202)
  for (let n = 0; n < 180; n++) {
    const state = await (await call(token, 'status', { id, checkpoints: true })).json()
    assert(!state.failed)
    if (state.ready) return { id, keys, peer }
    await delay(500)
  }
  throw Error('Worker timed out')
}
const a = await pair(),
  b = await pair()
try {
  const first = await generate(a)
  const second = await generate(b)
  await call(b, 'audio', { id: first.id, part: 0 }, 404)
  elapsed = 23 * 3600000
  const data = Buffer.from(await (await call(a, 'audio', { id: first.id, part: 0 })).arrayBuffer())
  const opened = nacl.box.open(data.subarray(24), data.subarray(0, 24), first.peer, first.keys.secretKey)
  assert(opened && opened.length > 1000)
  await call(a, 'ack', { id: first.id, through: 0 })
  await call(a, 'audio', { id: first.id, part: 0 }, 404)
  await call(b, 'audio', { id: second.id, part: 0 })
  elapsed = 25 * 3600000
  await call(b, 'audio', { id: second.id, part: 0 }, 404)
  console.log(
    'Passed: two paired clients, 23h pickup, owner isolation, deletion on acknowledgment and 25h expiry',
  )
} finally {
  await call(a, 'forget')
  await call(b, 'forget')
}
process.exit(0)
