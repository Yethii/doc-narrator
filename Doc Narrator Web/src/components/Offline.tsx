import { Pronunciations } from './Pronunciations'
import { isPaper } from '../audio/paper'
import { Updates, type UpdateState } from './Updates'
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
  BookOpen,
} from 'lucide-react'
import { bytesFor, removePack, install, message, type RecordInfo, type Pack } from '../data/store'
import { player } from '../audio/player'
import { Recordings, type SourceAction } from './Recordings'
import { macDraft, discardMacDraft } from '../audio/macDraft'
import { findMac, forgetMac, pairMac } from '../audio/mac'
import { voices, localSpeakers } from '../audio/voice'
import { Dialog, IconButton } from './Common'
import packs from '../packs.json'
export type Installed = { voice: boolean; assistant: boolean }
export type Prep = {
  id: string
  remote: boolean
  hint: string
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
  macOnly: boolean
  doc: RecordInfo
  close: () => void
  installed: boolean
  models: () => void
  prepare: (voice: string, remote?: boolean, paper?: boolean) => void
  prep?: Prep
  source: SourceAction
}
export function AudioOptions({
  macOnly,
  doc,
  close,
  installed,
  models,
  prepare,
  prep,
  source,
}: AudioProps) {
  const [paper, setPaper] = useState(
    () => isPaper(doc) && localStorage.getItem('paperNarration') !== 'off',
  )
  const [mac, setMac] = useState<{ pair: boolean }>()
  const [pin, setPin] = useState('')
  const [pairing, setPairing] = useState(false)
  const [selectedMacVoice, setMacVoice] = useState('')
  const macVoice = selectedMacVoice || (player.voice === 'system' ? 'af_heart' : player.voice)
  const [checking, setChecking] = useState(true)
  const [attempt, retry] = useState(0)
  const [create, setCreate] = useState(false)
  const hasAudio = !!doc.recordings?.length
  const listening = !macOnly && hasAudio && !create
  useEffect(() => {
    if (listening || doc.starter) return
    let alive = true,
      checkId = 0
    const check = () => {
      if (document.hidden) return
      const id = ++checkId
      setChecking(true)
      void findMac().then((result) => {
        if (!alive || id !== checkId) return
        setMac(result)
        setChecking(false)
      })
    }
    check()
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      alive = false
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [attempt, listening, doc.starter])
  const [voice, setVoice] = useState(
    installed && player.voice === 'system' && !!doc.recordings?.length ? 'af_heart' : player.voice,
  )
  const [system, setSystem] = useState(localSpeakers)
  const [native, setNative] = useState(localStorage.getItem('systemVoice') || '')
  const [error, setError] = useState('')
  const current = prep?.id === doc.id
  const [unfinished, setUnfinished] = useState<Awaited<ReturnType<typeof macDraft>>>()
  const complete = unfinished && unfinished.starts.length === doc.parts.length
  const issue = !current && localStorage.getItem('macIssue/' + doc.id)
  const [confirmDrop, setConfirmDrop] = useState(false)
  useEffect(() => {
    let live = true
    if (!current)
      void macDraft(doc.id)
        .then((draft) => {
          if (!live) return
          setUnfinished(draft)
          if (draft) {
            setMacVoice(draft.voice)
            setPaper(draft.paper)
          }
        })
        .catch(() => setError('Could not check saved progress.'))
    return () => {
      live = false
    }
  }, [doc.id, current])
  useEffect(() => {
    const update = () => setSystem(localSpeakers())
    window.speechSynthesis?.addEventListener('voiceschanged', update)
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', update)
  }, [])
  function select(id: string) {
    setVoice(id)
    if (id !== 'system') setMacVoice(id)
    if (!doc.recordings?.length) player.setVoice(id)
  }
  const [dictionary, setDictionary] = useState(false)
  if (dictionary) return <Pronunciations doc={doc} close={() => setDictionary(false)} />
  return (
    <Dialog title={macOnly ? 'Process on Mac' : 'Audio options'} close={close}>
      <button className="soft-btn fill dictionary-button" onClick={() => setDictionary(true)}>
        <BookOpen /> Pronunciation dictionary
      </button>
      {hasAudio && !macOnly && !doc.starter && (
        <div className="tabs audio-tabs">
          <button className={!create ? 'current' : ''} onClick={() => setCreate(false)}>
            Listen
          </button>
          <button className={create ? 'current' : ''} onClick={() => setCreate(true)}>
            New recording
          </button>
        </div>
      )}
      {issue && !complete && (
        <p className="error" role="alert">
          Last Mac attempt · {issue}
        </p>
      )}
      {unfinished && !current && (
        <div className="pack stack">
          <strong>{complete ? 'All sections downloaded' : 'Unfinished Mac audio'}</strong>
          <p>
            Saved through sentence {unfinished.starts.length} of {doc.parts.length} on this device ·{' '}
            {(unfinished.bytes / 1e6).toFixed(2)} MB.{' '}
            {complete
              ? 'Finish saving to make this recording playable. No Mac connection needed.'
              : 'Resume with the same voice and reading settings.'}
          </p>
          {complete && (
            <button
              className="primary fill"
              disabled={!!prep}
              onClick={() => prepare(unfinished.voice, true, unfinished.paper)}
            >
              Finish saving on this device
            </button>
          )}
          <button
            className="soft-btn"
            onClick={async () => {
              if (!confirmDrop) return setConfirmDrop(true)
              try {
                await discardMacDraft(doc.id, unfinished.id)
                localStorage.removeItem('macIssue/' + doc.id)
                setUnfinished(undefined)
                setConfirmDrop(false)
              } catch {
                setError('Could not remove unfinished audio.')
              }
            }}
          >
            {confirmDrop ? 'Confirm discard' : 'Discard unfinished audio'}
          </button>
        </div>
      )}
      {listening ? (
        <Recordings doc={doc} installed={installed} source={source} models={models} system={system} />
      ) : (
        <>
          {!doc.starter && (
            <>
              {!macOnly && !hasAudio && (
                <p>
                  Play starts live narration and queues the next two sentences with Kokoro. For
                  screen-off listening, prepare a recording here or on your Mac.
                </p>
              )}
              {current && prep.remote ? (
                <p>
                  Reopen this app within 24 hours after the Mac finishes or stops. Uncollected audio
                  stays encrypted in Mac memory until pickup or restart.
                </p>
              ) : complete ? null : mac ? (
                <div className="pack stack">
                  <strong>Kokoro 82M · BF16 on your Mac</strong>
                  <p>
                    Once you see “Mac started”, you can lock this device or switch apps. Reopen this app
                    to save the audio automatically. Encrypted audio waits in Mac memory for up to 24
                    hours after completion or until restart.
                  </p>
                  {current && (
                    <p>
                      Switching pauses preparation on this device. The Mac will start its own recording.
                    </p>
                  )}
                  {prep && !current && <p>Finish or cancel the other recording first.</p>}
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
                  {mac.pair ? (
                    <MacCode pin={pin} change={setPin} />
                  ) : (
                    <div className="line">
                      <small>Paired on this device</small>
                      {!prep && (
                        <button
                          className="text-link"
                          onClick={async () => {
                            try {
                              await forgetMac()
                              setPin('')
                              retry((n) => n + 1)
                            } catch (e) {
                              setError(message(e))
                            }
                          }}
                        >
                          Unpair
                        </button>
                      )}
                    </div>
                  )}
                  {error && (
                    <p className="error" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    className="primary fill"
                    disabled={pairing || (!!prep && !current) || (mac.pair && pin.length !== 8)}
                    onClick={async (event) => {
                      const button = event.currentTarget
                      if (mac.pair) {
                        setPairing(true)
                        setError('')
                        try {
                          await pairMac(pin)
                          setPin('')
                          setMac({ pair: false })
                        } catch (e) {
                          setError(message(e))
                          return
                        } finally {
                          setPairing(false)
                        }
                      }
                      if (button.isConnected) prepare(macVoice, true, paper)
                    }}
                  >
                    <Cpu />
                    {pairing
                      ? 'Pairing…'
                      : current
                        ? 'Switch to Mac'
                        : unfinished
                          ? 'Resume on Mac'
                          : hasAudio
                            ? 'Create with Mac'
                            : 'Prepare on Mac'}
                  </button>
                </div>
              ) : (
                <div className="pack stack mac-help">
                  <strong>{checking ? 'Looking for your Mac…' : 'Mac unavailable'}</strong>
                  {!checking && (
                    <>
                      <p>
                        Check that your Mac is awake and Tailscale is connected on both devices. Open Doc
                        Narrator from the private Mac address. You can still play live offline.
                      </p>
                      <button className="soft-btn" onClick={() => retry((n) => n + 1)}>
                        Retry Mac connection
                      </button>
                    </>
                  )}
                </div>
              )}
              {!(current && prep.remote) && doc.kind === 'PDF' && (
                <div className="stack pack">
                  <label className="night-option">
                    <input
                      type="checkbox"
                      checked={paper}
                      onChange={(e) => {
                        setPaper(e.target.checked)
                        if (isPaper(doc))
                          localStorage.setItem('paperNarration', e.target.checked ? 'on' : 'off')
                      }}
                    />
                    <strong>Paper narration</strong>
                  </label>
                  <p>
                    Skip numbered citations, reference lists, and most graph labels and formula fragments
                    in recordings. The original PDF stays intact.
                  </p>
                </div>
              )}
            </>
          )}
          {!macOnly && (
            <>
              <h3>{hasAudio ? 'Record on this device' : 'Narration voice'}</h3>
              <div className="voice-list">
                {installed &&
                  voices.map((v) => (
                    <button
                      key={v.id}
                      className={v.id === voice ? 'chosen' : ''}
                      onClick={() => select(v.id)}
                    >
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
                    <small>
                      {system.length ? system.length + ' local voices' : 'No local voice detected'}
                    </small>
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
            </>
          )}
          {current ? (
            <div className="stack">
              <p>
                {prep.stage} · {prep.elapsed}s · {prep.hint}
              </p>
              <progress
                value={prep.remote && prep.done >= 1 ? undefined : prep.done || undefined}
                max={1}
              />
              <button className="soft-btn" onClick={prep.cancel}>
                Cancel preparation
              </button>
            </div>
          ) : macOnly ? null : installed && voice !== 'system' ? (
            <>
              <p>Prepare on this device offline. Keep the app open until the recording is saved.</p>
              <button
                className="primary fill"
                disabled={!!prep}
                onClick={() => prepare(voice, undefined, paper)}
              >
                <FileAudio />
                {hasAudio ? 'Add recording on this device' : 'Prepare audio'}
              </button>
              {!hasAudio && (
                <button
                  className="text-link fill"
                  onClick={() => {
                    close()
                    void player.play()
                  }}
                >
                  Play live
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
          {error && (!mac || doc.starter || (current && prep.remote)) && (
            <p className="error">{error}</p>
          )}
        </>
      )}
    </Dialog>
  )
}
function MacCode({ pin, change }: { pin: string; change: (pin: string) => void }) {
  return (
    <>
      <p>
        Open Show Mac Code.command on your Mac. Enter the first code within five minutes to pair once.
      </p>
      <label>
        Code from Show Mac Code.command
        <input
          type="text"
          className="mac-code"
          placeholder="8 digits"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{8}"
          value={pin}
          onChange={(e) => change(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
        />
      </label>
    </>
  )
}

// Pair independently of the player, any active recording and the document library.
function MacPairing() {
  const [pin, setPin] = useState('')
  const [paired, setPaired] = useState<boolean>()
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void findMac().then((result) => {
      if (active && result) setPaired((known) => known ?? !result.pair)
    })
    return () => {
      active = false
    }
  }, [])
  return (
    <section className="pack stack" aria-label="Mac pairing">
      <strong>Process on Mac</strong>
      {paired ? (
        <p role="status">Paired on this device</p>
      ) : (
        <>
          <MacCode pin={pin} change={setPin} />
          <button
            className="soft-btn"
            disabled={waiting || pin.length !== 8}
            onClick={async () => {
              setWaiting(true)
              setError('')
              try {
                await pairMac(pin)
                setPin('')
                setPaired(true)
              } catch (e) {
                setError(message(e))
              } finally {
                setWaiting(false)
              }
            }}
          >
            {waiting ? 'Pairing…' : 'Pair with Mac'}
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}
export function Settings({
  font,
  resize,
  continuous,
  setContinuous,
  nightPDF,
  setNightPDF,
  update,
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
  update: UpdateState
  theme: string
  setTheme: (s: string) => void
  close: () => void
  offline: string
  models: () => void
}) {
  const [dictionary, setDictionary] = useState(false)
  if (dictionary) return <Pronunciations close={() => setDictionary(false)} />
  return (
    <Dialog title="Settings" close={close}>
      <div className="stack">
        <Updates update={update} settings />
        <button className="soft-btn fill" onClick={() => setDictionary(true)}>
          <BookOpen /> Pronunciation dictionary
        </button>
        <MacPairing />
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
        <div className="theme-grid">
          {Object.entries({
            Dark: '#000000',
            Graphite: '#31333b',
            Midnight: '#263e80',
            Ember: '#884825',
            Plum: '#643b71',
            Light: '#ffffff',
            Sepia: '#f3dfbc',
            Auto: 'linear-gradient(135deg,#fff 50%,#111 50%)',
          }).map(([t, color]) => (
            <button key={t} aria-pressed={t === theme} onClick={() => setTheme(t)}>
              <span aria-hidden="true" style={{ background: color }} />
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
