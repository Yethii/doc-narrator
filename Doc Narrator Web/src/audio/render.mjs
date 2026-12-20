import { phonemize } from 'phonemizer'
import { Mp3Encoder } from '@breezystack/lamejs'
import vocab from '../vocab.json' with { type: 'json' }
const sampleRate = 24000
async function tokens(text, voice) {
  const normalized = text
    .normalize('NFKC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[|•·]/g, ', ')
    .replace(/https?:\/\/\S+/gi, 'link')
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/\bDr\.\s/g, 'Doctor ')
    .replace(/\bMr\.\s/g, 'Mister ')
    .replace(/(\d)\.(\d+)/g, (_, x, y) => x + ' point ' + y.split('').join(' '))
    .replace(/\s+/g, ' ')
  const lang = voice[0] === 'a' ? 'en-us' : 'en'
  const pieces = normalized.split(/(\s*[;:,.!?—…"()]+\s*)/g)
  let result = ''
  for (const [i, piece] of pieces.entries()) {
    if (!piece) continue
    result += i % 2 ? piece : (await phonemize(piece, lang)).join(' ')
  }
  return Array.from(
    result.trim().replaceAll('r', 'ɹ').replaceAll('ʲ', 'j').replaceAll('x', 'k').replaceAll('ɬ', 'l'),
  )
    .map((c) => vocab[c])
    .filter((n) => Number.isInteger(n))
}
async function utter(text, voice, network, Tensor, style, heartbeat) {
  const ids = await tokens(text, voice)
  if (!ids.length) return new Int16Array(6000)
  const chunks = []
  // Oversized phoneme sequences are split at word boundaries instead of clipped.
  while (ids.length) {
    const end = ids.length <= 195 ? ids.length : Math.max(110, ids.lastIndexOf(16, 190))
    const words = ids.splice(0, end)
    heartbeat()
    if (!style) throw Error('Voice missing. Reinstall the voice pack.')
    const result = await network.run({
      input_ids: new Tensor('int64', BigInt64Array.from([0, ...words, 0], BigInt), [
        1,
        words.length + 2,
      ]),
      style: new Tensor('float32', style.slice(words.length * 256, words.length * 256 + 256), [1, 256]),
      speed: new Tensor('float32', Float32Array.of(1), [1]),
    })
    chunks.push(result.waveform.data)
  }
  const pcm = new Int16Array(chunks.reduce((n, c) => n + c.length, 0) + 2000)
  let offset = 0
  for (const data of chunks)
    for (const a of data) pcm[offset++] = Math.max(-32768, Math.min(32767, a * 32767))
  return pcm
}

export async function renderAudio(network, Tensor, style, voice, lines, report) {
  const encoder = new Mp3Encoder(1, sampleRate, 80)
  const starts = [],
    fragments = []
  let samples = 0
  for (const [index, line] of lines.entries()) {
    starts.push(samples / sampleRate)
    if (!line) {
      report(index + 1)
      continue
    }
    const pcm = await utter(line, voice, network, Tensor, style, () => report(index))
    samples += pcm.length
    fragments.push(new Uint8Array(encoder.encodeBuffer(pcm)))
    report(index + 1)
  }
  fragments.push(new Uint8Array(encoder.flush()))
  return {
    voice,
    starts,
    duration: samples / sampleRate,
    blob: new Blob(fragments, { type: 'audio/mpeg' }),
  }
}
