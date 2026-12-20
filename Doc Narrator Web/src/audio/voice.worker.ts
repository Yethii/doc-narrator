import './stream-iterator'
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { renderAudio } from './render.mjs'
import { message, voiceFiles } from '../data/store'
env.wasm.numThreads = 1
env.wasm.proxy = false
env.wasm.initTimeout = 30000
let network: InferenceSession | undefined
const speakers = new Map<string, Float32Array>()
async function init(report: (phase: string) => void) {
  if (network) return
  report('Loading speech runtime')
  // Supply a complete buffer to avoid streaming compilation from a service-worker
  // response inside a dedicated worker on mobile WebKit.
  const url = new URL(wasm, location.href).href
  const response = (await caches.match(url)) || (await fetch(url))
  if (!response.ok) throw Error('Speech runtime unavailable. Reopen the app while connected.')
  env.wasm.wasmBinary = await response.arrayBuffer()
  const files = await voiceFiles(report)
  for (const [key, file] of Object.entries(files)) {
    if (key.endsWith('.bin')) speakers.set(key.slice(0, -4), new Float32Array(file))
  }
  report('Starting voice engine')
  network = await InferenceSession.create(files['model_quantized.onnx'], {
    executionProviders: ['wasm'],
    enableCpuMemArena: false,
    enableMemPattern: false,
  })
  env.wasm.wasmBinary = undefined
}
type Job = { id: number; voice: string; lines: string[] }
async function render({ id, voice, lines }: Job) {
  await init((phase) => self.postMessage({ id, progress: 0, phase }))
  self.postMessage({ id, progress: 0, phase: 'Preparing pronunciation' })
  const result = await renderAudio(network!, Tensor, speakers.get(voice)!, voice, lines, (completed) => {
    self.postMessage({
      id,
      progress: completed / lines.length,
      phase:
        completed === lines.length
          ? 'Finishing MP3'
          : 'Sentence ' + (completed + 1) + ' of ' + lines.length,
    })
  })
  self.postMessage({ id, result })
}
let tail = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Job>) => {
  tail = tail
    .then(() => render(data))
    .catch((error) => self.postMessage({ id: data.id, error: message(error) }))
}
