import { useState, useEffect, useRef } from 'react'
import {
  Download,
  Trash2,
  ShieldCheck,
  Check,
  Cpu,
  AudioLines,
  Headphones,
  FileAudio,
  X,
  HardDrive,
} from 'lucide-react'
import { bytesFor, removePack, install, message, type RecordInfo, type Pack } from '../data/store'
import { player, trackFor } from '../audio/player'
import { findMac } from '../audio/mac'
import { voiceName, voices, localSpeakers } from '../audio/voice'
import { Dialog, IconButton, download } from './Common'
import packs from '../packs.json'
export type Installed = { voice: boolean; assistant: boolean }
export type Prep = {
  id: string
  remote: boolean
  stage: string
  elapsed: number
  done: number
  cancel: () => void
}
type ModelsProps = {
  installed: Installed
  changed: (p: Pack, add: boolean) => void
  close: () => void
  offline: string
}
export function Models({ installed, changed, close, offline }: ModelsProps) {
  const [task, setTask] = useState<{ pack: Pack; p: number }>()
  const [error, setError] = useState('')
  const [storage, setStorage] = useState('')
  const [remove, setRemove] = useState<Pack>()
  const abort = useRef<AbortController>(null)
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((s) => {
        if (s.usage) setStorage((s.usage / 1e6).toFixed(1) + ' MB used on this device')
      })
      .catch(() => {})
  }, [installed])
  async function get(pack: Pack) {
    const controller = new AbortController()
    abort.current = controller
    setTask({ pack, p: 0 })
    setError('')
    try {
      await navigator.storage?.persist?.().catch(() => false)
      await install(pack, (p) => setTask({ pack, p }), controller.signal)
      changed(pack, true)
    } catch (e) {
      if (!controller.signal.aborted) setError(message(e))
    } finally {
      setTask(undefined)
    }
  }
  async function drop(p: Pack) {
    try {
      await removePack(p)
      changed(p, false)
      setRemove(undefined)
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <Dialog
      title="Offline models"
      close={() => {
        abort.current?.abort()
        close()
      }}
    >
      <p>Install once, then run on this device. Your documents and questions stay here.</p>
      {(['voice', 'assistant'] as const).map((p) => {
        const pack = packs[p],
          ready = installed[p],
          running = task?.pack === p
        return (
          <section className="pack" key={p}>
            <div className="line">
              <span className="symbol">{p === 'voice' ? <AudioLines /> : <Cpu />}</span>
              <div className="grow">
                <strong>{pack.name}</strong>
                <small>
                  {p === 'voice' ? 'Four English voices' : 'Summaries and chat'} ·{' '}
                  {Math.round(bytesFor(p) / 1e6)} MB
                </small>
              </div>
              {ready ? (
                <span className="check">
                  <Check />
                  Installed
                </span>
              ) : running ? (
                <IconButton label="Cancel download" onClick={() => abort.current?.abort()}>
                  <X />
                </IconButton>
              ) : (
                <button
                  className="soft-btn"
                  aria-label={'Install ' + pack.name}
                  disabled={!!task}
                  onClick={() => get(p)}
                >
                  <Download />
                  Install
                </button>
              )}
            </div>
            <p>
              {p === 'voice'
                ? 'Read aloud as you go or make a continuous MP3 for screen-off listening.'
                : 'Ask questions about a document, or generate a focused summary. Older phones may run slowly.'}
            </p>
            {running && (
              <>
                <progress max={1} value={task.p} />
                <small>{Math.floor(task.p * 100)}% · Keep this window open</small>
              </>
            )}
            {ready &&
              (remove === p ? (
                <div className="controls">
                  <button className="danger" onClick={() => drop(p)}>
                    Remove model
                  </button>
                  <button onClick={() => setRemove(undefined)}>Cancel</button>
                </div>
              ) : (
                <button className="quiet" onClick={() => setRemove(p)}>
                  <Trash2 />
                  Remove
                </button>
              ))}
          </section>
        )
      })}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="notice">
        <HardDrive />
        {storage || 'Stored in this browser'}
      </div>
      <div className="notice">
        <ShieldCheck />
        {offline}
      </div>
    </Dialog>
  )
}
type AudioProps = {
  doc: RecordInfo
  close: () => void
  installed: boolean
  models: () => void
  prepare: (voice: string, pin?: string) => void
  prep?: Prep
  remove: () => void
}
export function AudioOptions({ doc, close, installed, models, prepare, prep, remove }: AudioProps) {
  const [mac, setMac] = useState<{ pair: boolean }>()
  const [pin, setPin] = useState('')
  const [macVoice, setMacVoice] = useState(player.voice === 'system' ? 'af_heart' : player.voice)
  useEffect(() => {
    void findMac().then(setMac)
  }, [])
  const [voice, setVoice] = useState(player.voice)
  const [system, setSystem] = useState(localSpeakers)
  const [native, setNative] = useState(localStorage.getItem('systemVoice') || '')
  const [error, setError] = useState('')
  const current = prep?.id === doc.id
  useEffect(() => {
    const update = () => setSystem(localSpeakers())
    window.speechSynthesis?.addEventListener('voiceschanged', update)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update)
  }, [])
  function select(id: string) {
    setVoice(id)
    if (id !== 'system') setMacVoice(id)
    player.setVoice(id)
  }
  async function exportMP3() {
    try {
      const track = await trackFor(doc)
      if (track) download(track.blob, doc.title + '.mp3')
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <Dialog title="Voice and audio" close={close}>
      {doc.audioVoice && (
        <div className="pack">
          <div className="line">
            <FileAudio />
            <strong className="grow">Saved audio · {voiceName(doc.audioVoice)}</strong>
            <IconButton label="Download MP3" onClick={exportMP3}>
              <Download />
            </IconButton>
          </div>
          <p>
            This recording plays as one track. Start playback before locking your phone. If your browser
            pauses, save the MP3 and play it from Files.
          </p>
          <button className="text-link" onClick={exportMP3}>
            <Download />
            Save MP3
          </button>
          {!doc.starter && (
            <button className="quiet" onClick={remove}>
              <Trash2 />
              Delete recording
            </button>
          )}
        </div>
      )}
      {!current && !doc.starter && (
        <>
          <p>
            Live speech can stop at a sentence when the screen locks. Prepare a single MP3, then press
            Play before locking.
          </p>
          {mac ? (
            <div className="pack stack">
              <strong>Mac available</strong>
              <p>
                Send this document’s text to your Mac for local processing. Keep the Mac window open.
                Return here to save the recording within an hour of completion.
              </p>
              <select
                className="native-voice"
                aria-label="Mac voice"
                value={macVoice}
                onChange={(e) => setMacVoice(e.target.value)}
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.locale}
                  </option>
                ))}
              </select>
              {mac.pair && (
                <label>
                  Code from Show Mac Code.command
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                  />
                </label>
              )}
              <button
                className="primary fill"
                disabled={!!prep || (mac.pair && pin.length !== 8)}
                onClick={() => prepare(macVoice, pin)}
              >
                <Cpu />
                {doc.audioVoice ? 'Replace audio on Mac' : 'Prepare on Mac'}
              </button>
            </div>
          ) : (
            <details className="mac-help">
              <summary>Prepare on Mac</summary>
              <p>
                Run Install on iPhone.command on your Mac with Tailscale connected on both devices.
                Reopen this panel for the Mac option. You can still prepare on this device offline.
              </p>
            </details>
          )}
        </>
      )}
      <h3>{doc.audioVoice ? 'Voice for new recordings' : 'Narration voice'}</h3>
      <div className="voice-list">
        {installed &&
          voices.map((v) => (
            <button key={v.id} className={v.id === voice ? 'chosen' : ''} onClick={() => select(v.id)}>
              <AudioLines />
              <span className="grow">
                {v.name}
                <small>{v.locale}</small>
              </span>
              {v.id === voice && <Check />}
            </button>
          ))}
        <button className={voice === 'system' ? 'chosen' : ''} onClick={() => select('system')}>
          <Headphones />
          <span className="grow">
            Device voice
            <small>{system.length ? system.length + ' local voices' : 'No local voice detected'}</small>
          </span>
          {voice === 'system' && <Check />}
        </button>
      </div>
      {voice === 'system' && system.length > 0 && (
        <select
          className="native-voice"
          aria-label="Device voice"
          value={native}
          onChange={(e) => {
            localStorage.setItem('systemVoice', e.target.value)
            setNative(e.target.value)
            select('system')
          }}
        >
          <option value="">Automatic</option>
          {system.map((v, i) => (
            <option key={i} value={v.voiceURI}>
              {v.name} ({v.lang})
            </option>
          ))}
        </select>
      )}
      {current ? (
        <div className="stack">
          <p>
            {prep.stage} · {prep.elapsed}s ·{' '}
            {prep.remote ? 'Keep your Mac running.' : 'Keep this app open.'}
          </p>
          <progress value={prep.done || undefined} max={1} />
          <button className="soft-btn" onClick={prep.cancel}>
            Cancel preparation
          </button>
        </div>
      ) : installed && voice !== 'system' ? (
        <>
          <p>Prepare on this device offline. Keep the app open until the recording is saved.</p>
          <button
            className="primary fill"
            disabled={!!prep || doc.audioVoice === voice}
            onClick={() => prepare(voice)}
          >
            <FileAudio />
            {doc.audioVoice ? 'Replace saved audio' : 'Prepare audio'}
          </button>
          {!doc.audioVoice && (
            <button
              className="text-link fill"
              onClick={() => {
                close()
                player.play()
              }}
            >
              Play live instead
            </button>
          )}
        </>
      ) : !installed ? (
        <button className="primary fill" onClick={models}>
          <Download />
          Get offline voices
        </button>
      ) : (
        <p>Choose a Kokoro voice above to prepare a recording.</p>
      )}
      {error && <p className="error">{error}</p>}
    </Dialog>
  )
}
function Updates({ busy }: { busy: boolean }) {
  const [state, setState] = useState('')
  const [pending, setPending] = useState<ServiceWorker>()
  useEffect(() => {
    navigator.serviceWorker
      ?.getRegistration()
      .then((r) => {
        if (r?.waiting) setPending(r.waiting)
      })
      .catch(() => {})
  }, [])
  async function check() {
    setState('Checking for updates…')
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      if (!reg) throw Error()
      await reg.update()
      const next = reg.waiting || reg.installing
      if (!next) {
        setState('You have the latest version.')
        return
      }
      const changed = () => {
        if (next.state === 'installed') {
          setPending(next)
          setState('Update ready.')
        } else if (next.state === 'redundant') setState('Update failed. Reconnect and try again.')
        else if (next.state === 'activated') setState('Update installed. Reopen the app.')
        else setState('Downloading update…')
      }
      changed()
      next.addEventListener('statechange', changed)
    } catch {
      setState('Connect to your Mac and run Install on iPhone to check for updates.')
    }
  }
  function apply() {
    if (!pending || busy) return
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
    pending.postMessage('activate-update')
    setState('Installing update…')
  }
  return (
    <>
      <button
        className="soft-btn"
        disabled={pending ? busy : state.endsWith('…')}
        onClick={pending ? apply : check}
      >
        {pending ? 'Update and reopen' : 'Check for updates'}
      </button>
      {pending && busy ? (
        <p>Pause playback and finish preparing audio first.</p>
      ) : (
        state && <p role="status">{state}</p>
      )}
    </>
  )
}
export function Settings({
  font,
  resize,
  continuous,
  setContinuous,
  nightPDF,
  setNightPDF,
  busy,
  theme,
  setTheme,
  close,
  offline,
  models,
}: {
  font: number
  resize: (n: number) => void
  continuous: boolean
  setContinuous: (v: boolean) => void
  nightPDF: boolean
  setNightPDF: (v: boolean) => void
  busy: boolean
  theme: string
  setTheme: (s: string) => void
  close: () => void
  offline: string
  models: () => void
}) {
  return (
    <Dialog title="Settings" close={close}>
      <div className="stack">
        <label>
          Reading size · {font}px
          <input
            type="range"
            aria-label="Reading size"
            min="15"
            max="32"
            value={font}
            onChange={(e) => resize(Number(e.target.value))}
          />
        </label>
        <p className="font-example" style={{ fontSize: font }}>
          The tide was on its way out.
        </p>
        <label>Appearance</label>
        <div className="tabs">
          {['Light', 'Sepia', 'Dark', 'Auto'].map((t) => (
            <button key={t} className={t === theme ? 'current' : ''} onClick={() => setTheme(t)}>
              {t}
            </button>
          ))}
        </div>
        <label>PDF pages</label>
        <div className="tabs">
          <button className={continuous ? 'current' : ''} onClick={() => setContinuous(true)}>
            Vertical scroll
          </button>
          <button className={!continuous ? 'current' : ''} onClick={() => setContinuous(false)}>
            Single page
          </button>
        </div>
        <label className="night-option">
          <input type="checkbox" checked={nightPDF} onChange={(e) => setNightPDF(e.target.checked)} />{' '}
          Darken PDF pages in dark mode
        </label>
        <button className="soft-btn" onClick={models}>
          <Cpu />
          Offline models
        </button>
        <Updates busy={busy} />
        <h3>Install on iPhone or iPad</h3>
        <p>
          Open this address in Safari, choose Share, then Add to Home Screen. Open the new app while
          connected. Wait for “Offline ready” and install your models there before going offline.
        </p>
        <div className="notice">
          <ShieldCheck />
          {offline}
        </div>
        <p>
          Private browsing, clearing site data or a low-storage cleanup can remove saved files. Keep a
          copy of your originals.
        </p>
      </div>
    </Dialog>
  )
}
