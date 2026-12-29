import { transcript, type Format } from '../audio/captions'
import { useState } from 'react'
import { AudioLines, Check, Download, Pause, Play, Trash2 } from 'lucide-react'
import { clock, fileSize, message, type RecordInfo, type Recording } from '../data/store'
import { player, trackFor } from '../audio/player'
import { voiceName, voices } from '../audio/voice'
import { download } from './Common'

export type SourceAction = (key?: string, remove?: boolean) => Promise<void>

export function Recordings({
  doc,
  installed,
  source,
  models,
  system,
}: {
  doc: RecordInfo
  installed: boolean
  source: SourceAction
  models: () => void
  system: SpeechSynthesisVoice[]
}) {
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState(player.voice)
  const items = doc.recordings || []
  const playing = player.get().id === doc.id && player.get().status !== 'paused'
  const livePlaying = !doc.activeRecording && playing && player.voice === live

  async function run(action: () => Promise<void>) {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await action()
      setConfirm('')
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  async function exportCopy(item: Recording, format?: Format) {
    const track = await trackFor(doc, item.id)
    if (!track) throw Error('Recording unavailable.')
    const stamp = item.created
      ? ' ' + new Date(item.created).toISOString().slice(0, 19).replace(/[:T]/g, '-')
      : ''
    const base = doc.title + ' - ' + voiceName(item.voice) + stamp
    if (format) download(transcript(doc, track, !!item.paper, format), base + '.' + format)
    else download(track.blob, base + '.mp3')
  }
  return (
    <section className="recordings" aria-label="Audio sources">
      <div className={'source-row live-source' + (!doc.activeRecording ? ' selected' : '')}>
        <button
          className="source-play"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (livePlaying) return player.pause()
              if (live !== player.voice) player.setVoice(live)
              await source()
            })
          }
        >
          {livePlaying ? <Pause /> : <AudioLines />}
          {livePlaying ? 'Pause live' : 'Play live'}
        </button>
        <select aria-label="Live voice" value={live} onChange={(e) => setLive(e.target.value)}>
          {installed &&
            voices.map((v) => (
              <option value={v.id} key={v.id}>
                {v.name}
              </option>
            ))}
          <option value="system">Device voice</option>
        </select>
      </div>
      {live === 'system' && !system.length && !installed && (
        <button className="text-link" onClick={models}>
          Get offline voices
        </button>
      )}
      <div className="line recording-summary">
        <strong>{doc.starter ? 'Included audio' : 'Saved on this device'}</strong>
        {!doc.starter && <span>{fileSize(doc.audioBytes || 0)}</span>}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {items.map((item) => {
        const selected = item.id === doc.activeRecording
        const active = selected && playing
        const name = voiceName(item.voice)
        return (
          <article className={'source-row' + (selected ? ' selected' : '')} key={item.id}>
            <button
              className="source-play"
              aria-pressed={selected}
              aria-label={(active ? 'Pause ' : 'Play ') + name + ' recording'}
              disabled={busy}
              onClick={() => run(async () => (active ? player.pause() : source(item.id)))}
            >
              <span className="play-disc">
                {active ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              </span>
              <span className="grow">
                <strong>
                  {name} · {clock(item.duration)}
                </strong>
                <small>
                  {item.origin}
                  {item.bytes > 0 && ' · ' + fileSize(item.bytes)}
                  {item.paper && ' · Paper mode'}
                </small>
                {item.created && (
                  <small>
                    {new Date(item.created).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </small>
                )}
              </span>
              {selected && (
                <span className="source-selected">
                  <Check />
                  {active ? 'Playing' : 'Selected'}
                </span>
              )}
            </button>
            {confirm === item.id ? (
              <div className="remove-recording">
                <p>
                  Delete this {name} recording from this device? The document, other recordings and
                  exported copies will stay.
                </p>
                <div className="line">
                  <button className="quiet" disabled={busy} onClick={() => setConfirm('')}>
                    Cancel
                  </button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() => run(() => source(item.id, true))}
                  >
                    Confirm deletion
                  </button>
                </div>
              </div>
            ) : (
              <div className="recording-actions">
                <button disabled={busy} onClick={() => run(() => exportCopy(item))}>
                  <Download />
                  Export MP3
                </button>
                {!doc.starter && (
                  <button disabled={busy} onClick={() => setConfirm(item.id)}>
                    <Trash2 />
                    Delete
                  </button>
                )}
              </div>
            )}
            {confirm !== item.id && (
              <details className="caption-export">
                <summary>Export transcript or subtitles</summary>
                <p>
                  Save a separate copy of the narration text with sentence timings. Private notes are
                  excluded.
                </p>
                <div className="recording-actions">
                  {(['txt', 'srt', 'vtt'] as const).map((format) => (
                    <button
                      key={format}
                      disabled={busy}
                      onClick={() => run(() => exportCopy(item, format))}
                    >
                      {format === 'txt' ? 'Text · TXT' : format.toUpperCase()}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </article>
        )
      })}
      {!doc.starter && (
        <p>Saved recordings play offline. Export MP3 makes a separate copy outside Doc Narrator.</p>
      )}
    </section>
  )
}
