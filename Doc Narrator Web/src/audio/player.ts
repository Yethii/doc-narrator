import { db, message, seconds, type RecordInfo, type Track } from '../data/store'
import { synth, selectedSpeaker } from './voice'
import { liveSentence, pendingLocal } from './local'
import { dictionaryKey, pronunciationFor, readDictionary } from './pronunciation'
import { pendingMac } from './mac'
import baked from '../data/sample-audio.json'

export type Progress = Pick<RecordInfo, 'pos' | 'offset' | 'finished'>
export type PlayerView = {
  id: string
  index: number
  status: 'paused' | 'playing' | 'loading'
  elapsed: number
  total: number
  ready: boolean
}
const initial: PlayerView = { id: '', index: 0, status: 'paused', elapsed: 0, total: 0, ready: false }
export const samples: Record<string, Omit<Track, 'blob'>> = baked
export async function trackFor(doc: RecordInfo, key = doc.activeRecording): Promise<Track | undefined> {
  if (!key) return
  const saved = await (await db).get('tracks', key)
  if (saved) {
    const { data, ...meta } = saved
    if (saved.parts) {
      const pieces: Blob[] = []
      const dbInstance = await db
      for (let i = 0; i < saved.parts; i++) {
        const bytes = await dbInstance.get('chunks', 'mac-audio/' + key + '/' + i)
        if (!bytes) throw Error('Recording section missing.')
        pieces.push(new Blob([bytes]))
      }
      return { ...meta, blob: new Blob(pieces, { type: 'audio/mpeg' }) }
    }
    return data
      ? { ...meta, blob: new Blob([data], { type: 'audio/mpeg' }) }
      : (saved as unknown as Track)
  }
  if (key === doc.id && doc.starter && samples[doc.id]) {
    const response = await fetch('/listen/' + doc.id + '.mp3')
    if (!response.ok) throw Error('Sample unavailable. Reopen the app while connected to the host.')
    return { ...samples[doc.id], blob: await response.blob() }
  }
}
export function atTime(starts: number[], t: number) {
  // Media elements round fractional seek times. Tolerate a few milliseconds at a cue.
  let a = 0,
    b = starts.length
  while (a + 1 < b) {
    const m = (a + b) >> 1
    if (starts[m] <= t + 0.003) a = m
    else b = m
  }
  return a
}
export class Player {
  private state = { ...initial }
  get = () => this.state
  private watchers = new Set<() => void>()
  listen = (fn: () => void) => {
    this.watchers.add(fn)
    return () => {
      this.watchers.delete(fn)
    }
  }
  private current?: RecordInfo
  private audio = new Audio()
  private track?: Track
  private url = ''
  private version = 0
  private utterance?: SpeechSynthesisUtterance
  private live = new AbortController()
  private queue = new Map<number, Promise<Track>>()
  private clip?: { start: number; track: Track }
  private lastWrite = 0
  private endOfTrack = false
  speed = Number(localStorage.getItem('speed')) || 1
  voice = localStorage.getItem('voice') || 'system'
  save: (id: string, p: Progress) => void = () => {}
  problem: (s: string, models?: boolean) => void = () => {}
  private emit(changes: Partial<PlayerView>) {
    this.state = { ...this.state, ...changes }
    synth.playing = this.state.status !== 'paused'
    for (const fn of this.watchers) fn()
    if (navigator.mediaSession) {
      navigator.mediaSession.playbackState = this.state.status === 'playing' ? 'playing' : 'paused'
    }
  }
  private persist(finished = false) {
    if (!this.current) return
    this.lastWrite = Date.now()
    this.save(this.current.id, {
      pos: this.state.index,
      offset: this.track ? this.state.elapsed : undefined,
      finished,
    })
  }
  private pronounce = pronunciationFor(readDictionary())
  refreshPronunciations() {
    this.pronounce = pronunciationFor(readDictionary())
    // Queued clips are keyed by sentence index. The synth cache itself is
    // keyed by the final voice and text, so it remains safe to reuse.
    if (!this.current || this.current.audioVoice) return
    if (this.state.status !== 'paused') this.pause()
    this.clearLive()
    this.setAudio()
  }
  constructor() {
    window.addEventListener('storage', (event) => {
      if (event.key === dictionaryKey || event.key === null) this.refreshPronunciations()
    })
    this.audio.preload = 'auto'
    document.body.appendChild(this.audio)
    this.audio.addEventListener('timeupdate', this.sync)
    this.audio.addEventListener('ended', () => {
      if (this.audio.ended && this.state.status !== 'paused') this.advance()
    })
    this.audio.addEventListener('play', () => {
      if (this.url && !this.audio.paused) this.emit({ status: 'playing' })
    })
    this.audio.addEventListener('pause', () => {
      if (this.url && !this.audio.ended && this.audio.paused && this.state.status === 'playing') {
        this.emit({ status: 'paused' })
        this.persist()
      }
    })
    window.addEventListener('pagehide', () => {
      if (this.state.status === 'playing') this.persist()
    })
    // A Home Screen app can miss media events while iOS suspends its page.
    // Read the element clock on return and again after the media process resumes.
    const reconcile = () => {
      if (!this.track || !this.url || this.endOfTrack || this.audio.seeking) return
      if (this.audio.ended) this.advance()
      else if (this.state.status === 'playing' || !this.audio.paused) {
        this.sync()
        if (this.audio.paused && this.state.status === 'playing') this.emit({ status: 'paused' })
      }
    }
    const resume = () => {
      if (document.hidden) {
        if (this.track && this.state.status === 'playing') this.persist()
        return
      }
      reconcile()
      window.setTimeout(reconcile, 500)
      window.setTimeout(reconcile, 1600)
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', resume)
    const media = navigator.mediaSession
    if (media) {
      const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
        play: () => this.play(),
        pause: () => this.pause(),
        stop: () => this.pause(),
        nexttrack: () => this.skip(1),
        previoustrack: () => this.skip(-1),
        seekforward: (d) => this.seek(this.state.elapsed + (d.seekOffset ?? 15)),
        seekbackward: (d) => this.seek(this.state.elapsed - (d.seekOffset ?? 15)),
        seekto: (d) => this.seek(d.seekTime ?? 0),
      }
      for (const [key, fn] of Object.entries(actions))
        try {
          media.setActionHandler(key as MediaSessionAction, fn)
        } catch {
          /* Unsupported by this browser. */
        }
    }
  }
  private sync = () => {
    if (!this.url || !this.current || this.audio.ended) return
    if (!this.track) {
      if (this.clip)
        this.follow(this.clip.start + atTime(this.clip.track.starts, this.audio.currentTime))
      return
    }
    const time = this.audio.currentTime,
      index = atTime(this.track.starts, time)
    const changed = this.state.index !== index
    this.emit({ elapsed: time, index })
    if (changed || Date.now() - this.lastWrite > 5000) this.persist()
    try {
      navigator.mediaSession?.setPositionState({
        duration: this.track.duration,
        playbackRate: this.speed,
        position: Math.min(time, this.track.duration),
      })
    } catch {
      /* Optional hardware seek display. */
    }
  }
  private follow(index: number) {
    if (!this.current || index === this.state.index) return
    this.emit({ index, elapsed: (this.state.total * index) / this.current.parts.length })
    this.persist()
  }
  private setAudio(blob?: Blob) {
    this.url && URL.revokeObjectURL(this.url)
    this.url = ''
    this.audio.pause()
    this.clip = undefined
    if (blob) {
      this.url = URL.createObjectURL(blob)
      this.audio.src = this.url
      this.audio.defaultPlaybackRate = this.speed
      this.audio.playbackRate = this.speed
    } else {
      this.audio.removeAttribute('src')
      this.audio.load()
    }
  }
  private clearLive() {
    this.live.abort()
    this.live = new AbortController()
    this.queue.clear()
    if (this.utterance) {
      this.utterance = undefined
      window.speechSynthesis?.cancel()
    }
  }
  close() {
    ++this.version
    this.clearLive()
    this.track = undefined
    this.current = undefined
    this.setAudio()
    this.emit(initial)
    if (navigator.mediaSession) navigator.mediaSession.metadata = null
  }
  async select(doc: RecordInfo, autoplay = false, force = false, loaded?: Track) {
    if (this.current?.id === doc.id && !force) {
      if (autoplay) this.play()
      return
    }
    if (this.current && this.current.id !== doc.id && this.state.status === 'playing') this.persist()
    this.close()
    const v = this.version
    this.current = doc
    if (!doc.audioVoice && this.voice !== 'system' && !autoplay && !pendingMac()) {
      // Begin filling the live queue as the reader opens. Avoid competing
      // with an interrupted recording while its cursor is being restored.
      void pendingLocal()
        .then((draft) => {
          if (!draft && v === this.version && this.voice !== 'system')
            this.buffer(doc.finished ? 0 : doc.pos)
        })
        .catch(() => {})
    }
    this.endOfTrack = doc.finished
    const index = doc.pos
    this.emit({
      id: doc.id,
      index,
      elapsed: (seconds(doc) * index) / doc.parts.length,
      total: seconds(doc),
      status: autoplay ? 'loading' : 'paused',
    })
    if (navigator.mediaSession && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'Audio',
        artist: 'Local',
        artwork: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
      })
    }
    if (doc.audioVoice) {
      try {
        const track = loaded ?? (await trackFor(doc))
        if (v !== this.version) return
        if (track) {
          this.track = track
          this.setAudio(track.blob)
          const time = doc.offset ?? track.starts[index] ?? 0
          // Avoid seeking to the end before a replay has loaded its metadata.
          if (time > 0 && !doc.finished) this.audio.currentTime = time
          this.emit({ ready: true, elapsed: time, total: track.duration })
        }
      } catch (e) {
        if (v === this.version) this.problem(message(e))
      }
    }
    if (v === this.version && autoplay) await this.play()
  }
  setSpeed(n: number) {
    this.speed = n
    this.audio.playbackRate = n
    this.audio.defaultPlaybackRate = n
    localStorage.setItem('speed', String(n))
    if (this.utterance && this.state.status === 'playing') {
      this.pause()
      this.play()
    }
    this.emit({})
  }
  setVoice(id: string) {
    if (!this.track) {
      this.pause()
      this.clearLive()
      this.setAudio()
    }
    this.voice = id
    if (this.current && !this.track && id !== 'system') this.buffer(this.state.index)
    localStorage.setItem('voice', id)
    this.emit({})
  }
  // UI snapshots lag the media clock between timeupdate events.
  recordingOffset() {
    return this.track && this.state.ready ? this.audio.currentTime : undefined
  }
  seek(time: number) {
    if (!this.current) return
    const t = Math.min(this.state.total, Math.max(0, time))
    if (this.track) {
      this.audio.currentTime = t
      this.endOfTrack = false
      this.emit({ elapsed: t, index: atTime(this.track.starts, t) })
      this.persist()
    } else this.jump(Math.floor((t / this.state.total) * this.current.parts.length))
  }
  skip(delta: number) {
    let next = this.state.index + delta
    const cues = this.track?.starts
    if (cues && delta < 0) {
      while (next > 0 && cues[next] === cues[next + 1]) next--
    }
    this.jump(next)
  }
  jump(i: number, play = this.state.status !== 'paused') {
    if (!this.current) return
    const index = Math.max(0, Math.min(i, this.current.parts.length - 1))
    this.endOfTrack = false
    if (this.track) {
      this.seek(this.track.starts[index] || 0)
      if (play && this.audio.paused) this.play()
      else if (!play) this.pause()
      return
    }
    this.pause()
    if (!this.queue.has(index)) this.clearLive()
    this.setAudio()
    this.emit({ index, elapsed: (this.state.total * index) / this.current.parts.length })
    this.persist()
    if (play) this.play()
  }
  pause() {
    ++this.version
    this.audio.pause()
    if (this.utterance) {
      this.utterance = undefined
      window.speechSynthesis?.cancel()
    }
    this.emit({ status: 'paused' })
    this.persist(this.endOfTrack)
  }
  toggle() {
    if (this.state.status === 'paused') this.play()
    else this.pause()
  }
  private advance() {
    if (!this.current) return
    const next = this.clip ? this.clip.start + this.clip.track.starts.length : this.state.index + 1
    if (!this.track && next < this.current.parts.length) {
      this.queue.delete(this.clip?.start ?? this.state.index)
      this.clip = undefined
      this.emit({
        index: next,
        elapsed: (this.state.total * next) / this.current.parts.length,
        status: 'loading',
      })
      void this.play()
    } else {
      this.endOfTrack = true
      this.emit({ status: 'paused', elapsed: this.state.total, index: this.current.parts.length - 1 })
      this.persist(true)
    }
  }
  private buffer(i: number) {
    for (let n = i; n < Math.min(i + 3, this.current!.parts.length); n++) {
      if (this.queue.has(n)) continue
      const job = liveSentence(
        this.current!.id,
        n,
        this.pronounce(this.current!.parts[n].text),
        this.voice,
        this.live.signal,
      )
      this.queue.set(n, job)
      job.catch(() => {
        if (this.queue.get(n) === job) this.queue.delete(n)
      })
    }
    for (const n of this.queue.keys()) if (n < i || n > i + 2) this.queue.delete(n)
    return this.queue.get(i)!
  }
  private batch(start: number, chars: number, limit: number) {
    const lines: string[] = []
    for (const part of this.current!.parts.slice(start, start + limit)) {
      const text = this.pronounce(part.text)
      if (lines.length && text.length > chars) break
      lines.push(text)
      chars -= text.length + 1
    }
    return lines
  }
  async play() {
    const doc = this.current
    if (!doc || this.state.status === 'playing') return
    if (this.endOfTrack) {
      if (this.track) this.setAudio(this.track.blob)
      this.jump(0, false)
    }
    const v = ++this.version
    const i = this.state.index
    this.emit({ status: 'loading' })
    this.persist()
    try {
      if (!this.track && this.voice === 'system') {
        const voice = selectedSpeaker()
        if (!voice) {
          this.emit({ status: 'paused' })
          this.problem('No local system voice was found. Install Kokoro for offline narration.', true)
          return
        }
        const lines = this.batch(i, 1800, 50)
        const offsets: number[] = []
        let pos = 0
        for (const text of lines) {
          offsets.push(pos)
          pos += text.length + 1
        }
        const line = new SpeechSynthesisUtterance(lines.join(' '))
        line.onboundary = (event) => {
          if (v === this.version) this.follow(i + atTime(offsets, event.charIndex))
        }
        this.utterance = line
        line.voice = voice
        line.lang = voice.lang
        line.rate = this.speed
        line.onstart = () => {
          if (v === this.version) this.emit({ status: 'playing' })
        }
        line.onend = () => {
          if (v === this.version) {
            this.utterance = undefined
            this.follow(i + lines.length - 1)
            this.advance()
          }
        }
        line.onerror = () => {
          if (v === this.version) {
            this.emit({ status: 'paused' })
            this.problem('Device voice failed. Select another local voice or install Kokoro.', true)
          }
        }
        speechSynthesis.speak(line)
        return
      }
      if (!this.track && !this.clip) {
        const clip = await this.buffer(i)
        if (v !== this.version) return
        this.setAudio(clip.blob)
        this.clip = { start: i, track: clip }
      }
      this.audio.playbackRate = this.speed
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      try {
        if (session) session.type = 'playback'
      } catch {
        /* Safari exposes this only on some versions. */
      }
      await this.audio.play()
      if (v === this.version) this.emit({ status: 'playing' })
    } catch (e) {
      if (v !== this.version) return
      this.emit({ status: 'paused' })
      if (e instanceof Error && e.name === 'NotAllowedError')
        this.problem('Audio is ready. Tap Play to start.')
      else {
        this.queue.delete(i)
        this.problem(message(e))
      }
    }
  }
}
export const player = new Player()
