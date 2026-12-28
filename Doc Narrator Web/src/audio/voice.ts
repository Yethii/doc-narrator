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
type Task = {
  voice: string
  line: string
  listeners: Set<AbortSignal>
  live: boolean
  recording: boolean
  promise: Promise<Track>
  resolve: (value: Track) => void
  reject: (error: Error) => void
}

// One model per page. Queue just one inference at a time so seeks and live
// playback take priority over a long recording without loading another model.
class Synth {
  private worker?: Worker
  private timer?: number
  private active?: Task
  private pending: Task[] = []
  playing = false
  get recordingQueued() {
    return this.active?.live && this.pending.some((task) => task.recording)
  }
  private recent = new Map<string, Track>()
  private arm() {
    clearTimeout(this.timer)
    if (this.active)
      this.timer = window.setTimeout(() => {
        if (document.hidden) return this.arm()
        this.stop('Voice engine stopped responding. Resume preparation or use your Mac.')
      }, 90000)
    else this.timer = window.setTimeout(() => this.stop(), 120000)
  }
  private warm(voice: string) {
    if (voice === 'system' || this.worker) return
    this.arm()
    const worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' })
    this.worker = worker
    worker.onmessage = ({ data }) => {
      if (worker !== this.worker) return
      this.arm()
      if (data.progress !== undefined || !this.active) return
      const job = this.active
      this.active = undefined
      if (data.error) job.reject(Error(data.error))
      else {
        if (this.recent.size >= 6) this.recent.delete(this.recent.keys().next().value!)
        this.recent.set(job.voice + '/' + job.line, data.result)
        job.resolve(data.result)
      }
      this.run()
    }
    worker.onmessageerror = () => this.stop('Could not receive audio.')
    worker.onerror = (e) => this.stop(e.message || 'Could not start the local voice engine.')
  }
  sentence(voice: string, line: string, signal: AbortSignal, live = false) {
    const hit = this.recent.get(voice + '/' + line)
    if (hit) return Promise.resolve(hit)
    const task = [this.active, ...this.pending].find((t) => t?.voice === voice && t.line === line)
    if (task) {
      task.live ||= live
      task.recording ||= !live
      task.listeners.add(signal)
      return task.promise
    }
    let resolve!: Task['resolve'], reject!: Task['reject']
    const promise = new Promise<Track>((ok, fail) => {
      resolve = ok
      reject = fail
    })
    this.pending.push({
      voice,
      line,
      live,
      recording: !live,
      promise,
      resolve,
      reject,
      listeners: new Set([signal]),
    })
    this.run()
    return promise
  }
  private run() {
    if (this.active) return
    while (this.pending.length) {
      const first = Math.max(
        0,
        this.pending.findIndex((t) => (this.playing ? t.live : t.recording)),
      )
      const task = this.pending.splice(first, 1)[0]
      if ([...task.listeners].every((signal) => signal.aborted)) {
        task.reject(Error('Canceled'))
        continue
      }
      this.active = task
      try {
        this.warm(task.voice)
        this.arm()
        this.worker!.postMessage({ voice: task.voice, lines: [task.line] })
      } catch {
        this.stop('Could not start the local voice engine.')
      }
      return
    }
    this.arm()
  }
  stop(reason = 'Canceled') {
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.worker = undefined
    this.recent.clear()
    for (const task of [this.active, ...this.pending]) task?.reject(Error(reason))
    this.pending = []
    this.active = undefined
  }
}
export const synth = new Synth()
export function localSpeakers() {
  return window.speechSynthesis?.getVoices().filter((v) => v.localService) ?? []
}

export function selectedSpeaker() {
  const all = localSpeakers()
  const selected = localStorage.getItem('systemVoice')
  return all.find((v) => v.voiceURI === selected) || all.find((v) => v.lang.startsWith('en')) || all[0]
}
