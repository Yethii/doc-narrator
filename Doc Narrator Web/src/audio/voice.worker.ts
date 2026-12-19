import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { phonemize } from 'phonemizer'
import { Mp3Encoder } from '@breezystack/lamejs'
import vocab from '../vocab.json'
import { message, model } from '../data/store'

const sampleRate = 24000
env.wasm.numThreads = 1
env.wasm.proxy = false
env.wasm.wasmPaths = { wasm: new URL(wasm, location.href).href }
let network: InferenceSession | undefined
const speakers = new Map<string, Float32Array>()
async function init() {
  if (network) return
  const files = await model('voice')
  for (const [key, file] of Object.entries(files)) {
    if (key.endsWith('.bin')) speakers.set(key.slice(0, -4), new Float32Array(await file.arrayBuffer()))
  }
  network = await InferenceSession.create(await files['model_quantized.onnx'].arrayBuffer(), {
    executionProviders: ['wasm'],
    enableCpuMemArena: false,
    enableMemPattern: false,
  })
}
async function tokens(text: string, voice: string) {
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
    .map((c) => (vocab as Record<string, number>)[c])
    .filter((n) => Number.isInteger(n))
}
async function utter(text: string, voice: string) {
  const ids = await tokens(text, voice)
  if (!ids.length) return new Int16Array(6000)
  const chunks: Float32Array[] = []
  // Oversized phoneme sequences are split at word boundaries instead of clipped.
  while (ids.length) {
    const end = ids.length <= 509 ? ids.length : Math.max(250, ids.lastIndexOf(16, 500))
    const words = ids.splice(0, end)
    const style = speakers.get(voice)
    if (!style) throw Error('Voice missing. Reinstall the voice pack.')
    const result = await network!.run({
      input_ids: new Tensor('int64', BigInt64Array.from([0, ...words, 0], BigInt), [
        1,
        words.length + 2,
      ]),
      style: new Tensor('float32', style.slice(words.length * 256, words.length * 256 + 256), [1, 256]),
      speed: new Tensor('float32', Float32Array.of(1), [1]),
    })
    chunks.push(result.waveform.data as Float32Array)
  }
  const pcm = new Int16Array(chunks.reduce((n, c) => n + c.length, 0) + 2000)
  let offset = 0
  for (const data of chunks)
    for (const a of data) pcm[offset++] = Math.max(-32768, Math.min(32767, a * 32767))
  return pcm
}
type Job = { id: number; voice: string; lines: string[] }
async function render({ id, voice, lines }: Job) {
  await init()
  const encoder = new Mp3Encoder(1, sampleRate, 80)
  const fragments: BlobPart[] = []
  const starts: number[] = []
  let samples = 0
  for (const [index, line] of lines.entries()) {
    starts.push(samples / sampleRate)
    const pcm = await utter(line, voice)
    samples += pcm.length
    const bytes = encoder.encodeBuffer(pcm)
    fragments.push(new Uint8Array(bytes))
    self.postMessage({ id, progress: (index + 1) / lines.length })
  }
  fragments.push(new Uint8Array(encoder.flush()))
  self.postMessage({
    id,
    result: {
      voice,
      starts,
      duration: samples / sampleRate,
      blob: new Blob(fragments, { type: 'audio/mpeg' }),
    },
  })
}
let tail = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Job>) => {
  tail = tail
    .then(() => render(data))
    .catch((error) => self.postMessage({ id: data.id, error: message(error) }))
}
