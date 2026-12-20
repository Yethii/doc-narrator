import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { Mp3Encoder } from '@breezystack/lamejs'

export const binary = fileURLToPath(new URL('./speech', import.meta.url))
export async function fastAudio(lines, report) {
  const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'ignore'] })
  const exited = once(child, 'close').catch(() => [-1])
  child.stdin.on('error', () => {})
  child.stdin.end(JSON.stringify(lines))
  const rate = 22050
  const encoder = new Mp3Encoder(1, rate, 80)
  const starts = [],
    chunks = []
  let samples = 0,
    data = Buffer.alloc(0)
  try {
    for await (const chunk of child.stdout) {
      data = Buffer.concat([data, chunk])
      while (data.length >= 4) {
        const size = data.readUInt32LE(0)
        if (size + 4 > data.length) break
        if (!size && /[\p{L}\p{N}]/u.test(lines[starts.length]))
          throw Error('Missing speech for a non-empty segment')
        starts.push(samples / rate)
        if (size) {
          const pcm = new Int16Array(data.buffer, data.byteOffset + 4, size / 2)
          samples += pcm.length
          chunks.push(Buffer.from(encoder.encodeBuffer(pcm)))
        }
        data = data.subarray(size + 4)
        if (starts.length % 4 === 0 || starts.length === lines.length) report(starts.length)
      }
    }
    const [exitCode] = await exited
    if (exitCode || !samples || starts.length !== lines.length) throw Error('Mac voice failed')
    chunks.push(Buffer.from(encoder.flush()))
    return {
      track: { starts, duration: samples / rate, voice: 'mac_samantha' },
      data: Buffer.concat(chunks),
    }
  } finally {
    if (child.exitCode === null) child.kill()
  }
}
