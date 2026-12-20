import { InferenceSession, Tensor } from 'onnxruntime-node'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderAudio } from '../src/audio/render.mjs'

process.once('disconnect', () => process.exit())
process.once('message', async ({ folder, voice, lines }) => {
  try {
    const raw = await readFile(join(folder, voice + '.bin'))
    const style = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
    const network = await InferenceSession.create(join(folder, 'model_quantized.onnx'), {
      executionProviders: ['cpu'],
      intraOpNumThreads: 4,
      interOpNumThreads: 1,
      enableMemPattern: false,
    })
    const { blob, ...track } = await renderAudio(network, Tensor, style, voice, lines, (completed) =>
      process.send({ completed }),
    )
    await network.release()
    process.send({ track, data: Buffer.from(await blob.arrayBuffer()) }, () => process.exit())
  } catch {
    process.exit(1)
  }
})
