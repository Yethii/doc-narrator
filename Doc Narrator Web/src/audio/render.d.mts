import type { InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import type { Track } from '../data/store'
export function renderAudio(
  network: InferenceSession,
  tensor: typeof Tensor,
  style: Float32Array,
  voice: string,
  lines: string[],
  report: (completed: number) => void,
): Promise<Track>
