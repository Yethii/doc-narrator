import type { Track } from '../data/store'
export const voices = [
  { id: 'af_heart', name: 'Heart', locale: 'American English' },
  { id: 'am_michael', name: 'Michael', locale: 'American English' },
  { id: 'bf_emma', name: 'Emma', locale: 'British English' },
  { id: 'bm_george', name: 'George', locale: 'British English' },
]
export function voiceName(id: string) {
  if (id === 'mac_samantha') return 'Samantha'
  return voices.find((v) => v.id === id)?.name || 'Device voice'
}
export class Synth {
  private worker?: Worker
  private next = 0
  private timer?: number
  private arm() {
    clearTimeout(this.timer)
    if (this.jobs.size)
      this.timer = window.setTimeout(
        () =>
          this.close('Voice engine stopped responding. Retry with the app open or prepare on your Mac.'),
        90000,
      )
  }
  private jobs = new Map<
    number,
    {
      resolve: (track: Track) => void
      reject: (e: Error) => void
      report?: (n: number, phase: string) => void
    }
  >()
  speak(voice: string, lines: string[], report?: (n: number, phase: string) => void) {
    if (!this.worker) {
      this.worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = ({ data }) => {
        const job = this.jobs.get(data.id)
        if (!job) return
        if (data.progress !== undefined) {
          this.arm()
          job.report?.(data.progress, data.phase)
          return
        }
        this.jobs.delete(data.id)
        this.arm()
        if (data.error) job.reject(Error(data.error))
        else job.resolve(data.result)
      }
      this.worker.onmessageerror = () => this.close('The browser could not receive the recording.')
      this.worker.onerror = (e) => this.close(e.message || 'Could not start the local voice engine.')
    }
    const id = ++this.next
    return new Promise<Track>((resolve, reject) => {
      this.jobs.set(id, { resolve, reject, report })
      this.arm()
      this.worker!.postMessage({ id, voice, lines })
    })
  }
  close(reason = 'Canceled') {
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.worker = undefined
    for (const job of this.jobs.values()) job.reject(Error(reason))
    this.jobs.clear()
  }
}
export function localSpeakers() {
  return window.speechSynthesis?.getVoices().filter((v) => v.localService) ?? []
}
