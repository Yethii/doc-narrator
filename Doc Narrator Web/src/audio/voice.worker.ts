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
type Job = { voice: string; lines: string[] }
async function render({ voice, lines }: Job) {
  const heartbeat = () => self.postMessage({ progress: true })
  await init(heartbeat)
  const result = await renderAudio(network!, Tensor, speakers.get(voice)!, voice, lines, heartbeat)
  self.postMessage({ result })
}
self.onmessage = ({ data }: MessageEvent<Job>) => {
  render(data).catch((error) => self.postMessage({ error: message(error) }))
}
