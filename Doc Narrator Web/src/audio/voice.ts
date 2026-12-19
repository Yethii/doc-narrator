import type { Track } from '../data/store'
export const voices = [
  { id: 'af_heart', name: 'Heart', locale: 'American English' },
  { id: 'am_michael', name: 'Michael', locale: 'American English' },
  { id: 'bf_emma', name: 'Emma', locale: 'British English' },
  { id: 'bm_george', name: 'George', locale: 'British English' },
]
export function voiceName(id: string) {
  return voices.find((v) => v.id === id)?.name || 'Device voice'
}
export class Synth {
  private worker?: Worker
  private next = 0
  private jobs = new Map<
    number,
    { resolve: (track: Track) => void; reject: (e: Error) => void; report?: (n: number) => void }
  >()
  speak(voice: string, lines: string[], report?: (n: number) => void) {
    if (!this.worker) {
      this.worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data }) => {
        const job = this.jobs.get(data.id)
        if (!job) return
        if (data.progress !== undefined) {
          job.report?.(data.progress)
          return
        }
        this.jobs.delete(data.id)
        if (data.error) job.reject(Error(data.error))
        else job.resolve(data.result)
      }
      this.worker.onerror = (e) => this.close(e.message || 'Could not start the local voice engine.')
    }
    const id = ++this.next
    return new Promise<Track>((resolve, reject) => {
      this.jobs.set(id, { resolve, reject, report })
      this.worker!.postMessage({ id, voice, lines })
    })
  }
  close(reason = 'Canceled') {
    this.worker?.terminate()
    this.worker = undefined
    for (const job of this.jobs.values()) job.reject(Error(reason))
    this.jobs.clear()
  }
}
export function localSpeakers() {
  return window.speechSynthesis?.getVoices().filter((v) => v.localService) ?? []
}
