import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { ChevronDown, Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward } from 'lucide-react'
import { player, type PlayerView } from '../audio/player'
import { voiceName } from '../audio/voice'
import { clock, type RecordInfo } from '../data/store'
import { Cover } from './Common'
import './listening.css'

export const playbackSpeeds = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

type Props = {
  doc: RecordInfo
  now: PlayerView
  children: ReactNode
  close: () => void
}

export function ListeningMode({ doc, now, children, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    toggle.current?.focus({ preventScroll: true })
    return () => node.close()
  }, [])

  const index = now.id === doc.id ? now.index : doc.pos
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // Keep keyboard focus on the scroll region when a long passage advances.
    if (stage.current) stage.current.scrollTop = 0
  }, [index])

  const text = doc.parts[index].text
  const next = doc.parts[index + 1]
  const paused = now.status === 'paused'
  const loading = now.status === 'loading'
  // Only a loaded recording has an audio clock. Live speech can seek by sentence.
  const recorded = now.ready
  const maximum = recorded ? now.total : doc.parts.length - 1
  const position = recorded ? Math.min(now.elapsed, maximum) : index
  const progress = maximum ? position / maximum : Number(doc.finished)
  const location = 'Sentence ' + (index + 1) + ' of ' + doc.parts.length
  const unavailable = !!doc.audioVoice && !recorded

  return (
    <dialog
      ref={dialog}
      className="listening"
      aria-label="Listening mode"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
        if (event.code === 'Space' && !(event.target instanceof HTMLButtonElement)) {
          event.preventDefault()
          if (!unavailable) player.toggle()
          return
        }
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        event.preventDefault()
        const forward = event.key === 'ArrowRight'
        if (!unavailable && (forward ? !!next : index > 0)) player.skip(forward ? 1 : -1)
      }}
    >
      <div className="listening-head">
        <button aria-label="Exit listening mode" title="Back to reader" onClick={close}>
          <ChevronDown />
        </button>
        <div className="listening-book">
          <Cover doc={doc} />
          <div>
            <strong>{doc.title}</strong>
            <span>
              {voiceName(doc.audioVoice || player.voice)} ·{' '}
              {doc.audioVoice ? 'Saved audio' : 'Live voice'}
            </span>
          </div>
        </div>
        <label className="listening-rate">
          {player.speed}×
          <select
            aria-label="Playback speed"
            value={player.speed}
            onChange={(event) => player.setSpeed(Number(event.target.value))}
          >
            {playbackSpeeds.map((speed) => (
              <option key={speed} value={speed}>
                {speed}×
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className="listening-stage"
        ref={stage}
        tabIndex={0}
        role="region"
        aria-label="Current passage"
      >
        <div className="listening-passage" key={index}>
          <div className="listening-cue" data-playing={!paused}>
            <span aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            {loading || unavailable ? 'Buffering' : doc.finished ? 'Finished' : location}
          </div>
          <p className="listening-current" dir="auto" data-long={text.length > 115}>
            {text}
          </p>
          {next && (
            <p className="listening-next" dir="auto">
              {next.text}
            </p>
          )}
        </div>
      </div>

      <div className="listening-deck">
        <div className="listening-scrub">
          <div className="listening-track" aria-hidden="true">
            <div style={{ width: progress * 100 + '%' }} />
          </div>
          <input
            aria-label={recorded ? 'Playback position' : 'Sentence position'}
            aria-valuetext={recorded ? clock(position) + ' of ' + clock(maximum) : location}
            type="range"
            min={0}
            max={maximum}
            step={recorded ? 0.1 : 1}
            value={position}
            disabled={!maximum || unavailable}
            onChange={(event) => {
              const value = event.target.valueAsNumber
              if (recorded) player.seek(value)
              else player.jump(value)
            }}
          />
        </div>
        <div className="listening-time">
          <span>{recorded ? clock(position) : 'Sentence ' + (index + 1)}</span>
          <span>
            {recorded ? '−' + clock(Math.ceil(maximum - position)) : doc.parts.length + ' total'}
          </span>
        </div>
        <div className="listening-transport">
          <button
            aria-label="Previous sentence"
            disabled={!index || unavailable}
            onClick={() => player.skip(-1)}
          >
            <SkipBack fill="currentColor" />
          </button>
          {recorded && (
            <button aria-label="Back 10 seconds" onClick={() => player.seek(now.elapsed - 10)}>
              <RotateCcw />
              <span>10</span>
            </button>
          )}
          <button
            className="listening-play"
            ref={toggle}
            aria-label={paused ? 'Play' : 'Pause'}
            disabled={unavailable}
            onClick={() => player.toggle()}
          >
            {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
          </button>
          {recorded && (
            <button aria-label="Forward 10 seconds" onClick={() => player.seek(now.elapsed + 10)}>
              <RotateCw />
              <span>10</span>
            </button>
          )}
          <button
            aria-label="Next sentence"
            disabled={!next || unavailable}
            onClick={() => player.skip(1)}
          >
            <SkipForward fill="currentColor" />
          </button>
        </div>
      </div>
      {children}
    </dialog>
  )
}
