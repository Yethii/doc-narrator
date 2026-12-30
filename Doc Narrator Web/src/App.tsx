import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  LibraryBig,
  Heart,
  Bookmark,
  Headphones,
  HardDriveDownload,
  Settings2,
  Menu as MenuIcon,
  CheckCircle2,
  X,
  Pause,
  Play,
  CloudOff,
} from 'lucide-react'
import { Updates, useUpdates } from './components/Updates'
import { Brand, Busy, IconButton, Cover } from './components/Common'
import { Library, type Section } from './components/Library'
import { Review } from './components/Transfer'
import { recoverTransfers, matches, installTransfer, type Incoming, type Match } from './data/transfer'
import { Importer } from './components/Importer'
import { ListeningMode } from './components/ListeningMode'
import { Reader, SpeedDialog, type ReaderAction } from './components/Reader'
import { AudioOptions, Models, Settings, type Installed, type Prep } from './components/Offline'
import { Menu, MarkDialog, TimerDialog } from './components/Tools'
import { Ask } from './components/Ask'
import {
  db,
  addTrack,
  changeTrack,
  dropDoc,
  saveDoc,
  saveImports,
  libraryDocs,
  type Imported,
  keyFor,
  message,
  type Pack,
  type RecordInfo,
} from './data/store'
import { makeDoc, parseText } from './data/parse'
import { receiveShare } from './data/share'
import { seed } from './data/samples'
import { player, trackFor } from './audio/player'
import { onMac, pendingMac, clearMac } from './audio/mac'
import { recordingLines, isPaper } from './audio/paper'
import { pronunciationFor, readDictionary } from './audio/pronunciation'
import { synth } from './audio/voice'
import { discardDraft, pendingLocal, localRecording } from './audio/local'
type Modal = ReaderAction | 'add' | 'models' | ''
const links = [
  ['Library', LibraryBig],
  ['Favorites', Heart],
  ['Bookmarks', Bookmark],
  ['Saved audio', Headphones],
] as const

export default function App() {
  const [docs, setDocs] = useState<RecordInfo[]>([])
  const latest = useRef<RecordInfo[]>([])
  const [loaded, setLoaded] = useState(false),
    [fatal, setFatal] = useState('')
  const [offline, setOffline] = useState('Saving app offline…')
  const update = useUpdates(offline === 'Offline ready')
  const [section, setSection] = useState<Section>('Library')
  const [reader, setReader] = useState('')
  const [panel, setPanel] = useState(false)
  const [modal, setModal] = useState<Modal>('')
  const listening = modal === 'listening'
  const [target, setTarget] = useState(''),
    [markIndex, setMarkIndex] = useState(0)
  const [packs, setPacks] = useState<Installed>({ voice: false, assistant: false })
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'Dark')
  const [continuous, setContinuous] = useState(localStorage.getItem('pageLayout') !== 'single')
  const [nightPDF, setNightPDF] = useState(localStorage.getItem('nightPDF') !== 'off')
  const [font, setFont] = useState(Number(localStorage.getItem('size')) || 21)
  const [notification, notify] = useState('')
  const [incoming, setIncoming] = useState<{ input: Incoming; found: Match[] }>()
  const [prep, setPrep] = useState<Prep>()
  const [expanded, setExpanded] = useState(false)
  const running = useRef<{ id: string; remote: boolean; controller: AbortController } | null>(null)
  const [until, setUntil] = useState(0)
  const now = useSyncExternalStore(player.listen, player.get)
  const doc = docs.find((d) => d.id === reader)
  const subject = docs.find((d) => d.id === target)
  const playing = docs.find((d) => d.id === now.id)
  function publish(all: RecordInfo[]) {
    latest.current = all
    setDocs(all)
  }
  function patch(id: string, changes: Partial<RecordInfo>, persist = true) {
    const before = latest.current.find((d) => d.id === id)
    if (!before) return
    const after = { ...before, ...changes }
    publish(latest.current.map((d) => (d.id === id ? after : d)))
    if (persist)
      return saveDoc(after)
        .then(() => true)
        .catch((e) => {
          notify('Could not save changes. ' + message(e))
          return false
        })
  }
  function open(d: RecordInfo, play = false, index?: number) {
    if (d.kind === 'File') return show('menu', d)
    if (d.id !== reader) history.pushState({ reader: d.id }, '', '#read/' + d.id)
    setReader(d.id)
    setModal('')
    setPanel(false)
    const next = latest.current.find((x) => x.id === d.id) || d
    patch(d.id, { last: Date.now() })
    void player.select(next, play).then(() => {
      if (index !== undefined && player.get().id === d.id) player.jump(index, play)
    })
  }
  function back() {
    if (history.state?.reader && history.length > 1) history.back()
    else {
      history.replaceState({}, '', '/')
      setReader('')
    }
    setSection('Library')
  }
  function show(name: Modal, d = doc) {
    if (d) setTarget(d.id)
    if (name === 'mark') {
      player.pause()
      setMarkIndex(now.index)
    }
    setPanel(false)
    setModal(name)
  }
  const close = () => setModal('')
  useEffect(() => {
    player.problem = (s, models) => {
      notify(s)
      if (models) setModal('models')
    }
    player.save = (id, update) => patch(id, { ...update, last: Date.now() })
    const route = () => {
      const target = latest.current.find((x) => x.kind !== 'File' && location.hash === '#read/' + x.id)
      setReader(target?.id || '')
      if (target) void player.select(target)
      setModal('')
      setPanel(false)
    }
    async function init() {
      await seed()
      await recoverTransfers().catch(() => {})
      const database = await db
      const keys = await database.getAllKeys('packs')
      const voice = keys.includes(keyFor('voice'))
      if (!voice && player.voice !== 'system') player.setVoice('system')
      setPacks({ voice, assistant: keys.includes(keyFor('assistant')) })
      publish(await libraryDocs())
      route()
      const token = new URLSearchParams(location.search).get('share')
      if (token !== null) {
        history.replaceState({}, '', '/')
        try {
          await add(await receiveShare(token))
        } catch (e) {
          notify('Could not save this share. ' + message(e))
        }
      }
      const job = pendingMac()
      if (job) {
        const item = latest.current.find((d) => d.id === job.docId)
        if (item) void prepare(item, job.voice, true, job, job.paper)
        else clearMac(job.id)
      } else if (voice) {
        const draft = await pendingLocal()
        if (draft) {
          const item = latest.current.find((d) => d.id === draft.docId)
          if (item) void prepare(item, draft.voice, false, undefined, draft.paper, draft.next)
          else void discardDraft(draft.docId)
        }
      }
      setLoaded(true)
    }
    init().catch((e) => setFatal(message(e)))
    window.addEventListener('popstate', route)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then(async (reg) => {
          const installing = reg.installing
          const fail = () => {
            if (!reg.active && installing?.state === 'redundant') setOffline('Offline setup failed')
          }
          reg.installing?.addEventListener('statechange', fail)
          await navigator.serviceWorker.ready
          setOffline('Offline ready')
        })
        .catch(() => setOffline('Offline setup failed'))
    } else setOffline(import.meta.env.DEV ? 'Development build' : 'HTTPS required for offline use')
    return () => window.removeEventListener('popstate', route)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute(
        'content',
        listening
          ? '#000000'
          : getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
      )
  }, [theme, listening])
  useEffect(() => {
    localStorage.setItem('pageLayout', continuous ? 'continuous' : 'single')
    localStorage.setItem('nightPDF', nightPDF ? 'on' : 'off')
    document.documentElement.dataset.nightPdf = nightPDF ? 'on' : 'off'
  }, [continuous, nightPDF])
  useEffect(() => {
    localStorage.setItem('size', String(font))
  }, [font])
  useEffect(() => {
    if (!notification) return
    const t = setTimeout(() => notify(''), 6000)
    return () => clearTimeout(t)
  }, [notification])
  useEffect(() => {
    if (!until) return
    const stop = () => {
      if (Date.now() >= until) {
        player.pause()
        setUntil(0)
        notify('Sleep timer ended.')
      }
    }
    const id = window.setTimeout(stop, Math.max(0, until - Date.now()))
    document.addEventListener('visibilitychange', stop)
    return () => {
      clearTimeout(id)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [until])
  useEffect(() => {
    const shortcuts = (e: KeyboardEvent) => {
      if (
        modal ||
        panel ||
        !reader ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target as Element)?.closest('input,textarea,button,select,[role="button"]')
      )
        return
      if (e.code === 'Space') {
        e.preventDefault()
        player.toggle()
      }
      if (e.key === 'ArrowRight') player.skip(1)
      if (e.key === 'ArrowLeft') player.skip(-1)
    }
    document.addEventListener('keydown', shortcuts)
    return () => document.removeEventListener('keydown', shortcuts)
  }, [reader, modal, panel])
  async function add(items: Imported[]) {
    const input = items[0]?.transfer
    if (input) {
      const found = await matches(input, latest.current)
      close()
      setIncoming({ input, found })
      return
    }
    await saveImports(items)
    publish([...items.map((i) => i.doc), ...latest.current])
    setSection('Library')
    close()
    if (items.length === 1) open(items[0].doc)
    else notify(items.length + ' items saved on this device.')
  }
  async function remove(d: RecordInfo) {
    if (prep?.id === d.id) prep.cancel()
    if (player.get().id === d.id) player.close()
    try {
      await dropDoc(d.id)
      localStorage.removeItem('macIssue/' + d.id)
    } catch (e) {
      notify('Could not delete this copy. ' + message(e))
      return
    }
    publish(latest.current.filter((item) => item.id !== d.id))
    close()
    if (reader === d.id) back()
  }
  function packChanged(p: Pack, value: boolean) {
    setPacks((prev) => ({ ...prev, [p]: value }))
    if (p === 'voice') {
      if (!value) {
        if (!prep?.remote) prep?.cancel()
        synth.stop()
      }
      player.setVoice(value ? 'af_heart' : 'system')
    }
  }
  async function prepare(
    d: RecordInfo,
    voice: string,
    remote = false,
    resume?: ReturnType<typeof pendingMac>,
    paper = isPaper(d) && localStorage.getItem('paperNarration') !== 'off',
    next = 0,
  ) {
    const prior = running.current
    if (prior) {
      if (!remote || prior.remote || prior.id !== d.id) return
      prior.controller.abort()
    }
    const controller = new AbortController()
    running.current = { id: d.id, remote, controller }
    const signal = controller.signal
    close()
    setExpanded(false)
    const started = Date.now()
    let finished = false,
      lock: WakeLockSentinel | undefined
    const clearProgress = () => {
      if (running.current?.controller === controller) {
        running.current = null
        setPrep(undefined)
      }
    }
    const cancel = async () => {
      if (signal.aborted) return
      controller.abort()
      const job = pendingMac()
      if (remote && job?.docId === d.id) clearMac(job.id)
      // A page reload can abort an outstanding IndexedDB deletion. Leave
      // progress visible until the transaction commits.
      try {
        await discardDraft(d.id)
      } catch (e) {
        notify('Could not discard the unfinished recording. ' + message(e))
      } finally {
        clearProgress()
      }
    }
    let accepted = !!resume
    const report = (done: number, stage: string) => {
      if (!signal.aborted)
        setPrep({
          id: d.id,
          remote,
          hint: !remote
            ? 'On this device · Keep app open'
            : done >= 1
              ? 'Saving on this device'
              : accepted
                ? 'Mac · You can lock the screen'
                : 'Connecting · Wait for Mac started',
          done,
          stage,
          elapsed: Math.floor((Date.now() - started) / 1000),
          cancel,
        })
    }
    report(
      (resume?.completed || next) / d.parts.length,
      remote ? 'Connecting to Mac' : next ? 'Resuming recording' : 'Starting voice worker',
    )
    const timer = setInterval(() => {
      if (!signal.aborted)
        setPrep((p) => p && { ...p, elapsed: Math.floor((Date.now() - started) / 1000) })
    }, 1000)
    const stayAwake = () => {
      if (remote || document.hidden || (lock && !lock.released)) return
      void navigator.wakeLock
        ?.request('screen')
        .then((value) => {
          if (finished || signal.aborted) void value.release()
          else lock = value
        })
        .catch(() => {})
    }
    stayAwake()
    document.addEventListener('visibilitychange', stayAwake)
    try {
      // A job uses one immutable snapshot. An accepted Mac job already owns its text.
      const lines = resume ? [] : recordingLines(d, paper).map(pronunciationFor(readDictionary()))
      const track = remote
        ? await onMac(d, lines, voice, paper, signal, report, resume, () => {
            accepted = true
            notify(
              'Mac started. You can lock the screen. Reopen to collect audio within 24 hours of completion.',
            )
          })
        : await localRecording(d, lines, voice, paper, signal, report)
      if (signal.aborted) return
      report(1, 'Saving to this device')
      const changes = await addTrack(
        d.id,
        track,
        remote,
        d.kind === 'PDF' ? paper : undefined,
        signal,
        () => {
          const active = player.get()
          return (
            (active.id !== d.id || active.status === 'paused') &&
            latest.current.find((x) => x.id === d.id)?.activeRecording === d.activeRecording
          )
        },
      )
      const job = pendingMac()
      if (remote && job?.docId === d.id) clearMac(job.id)
      if (remote) localStorage.removeItem('macIssue/' + d.id)
      patch(d.id, changes, false)
      const saved = latest.current.find((x) => x.id === d.id)
      if (saved && player.get().id === d.id && changes.activeRecording === changes.recordings[0].id)
        void player.select(saved, false, true, 'blob' in track ? track : undefined)
      notify('Audio saved on this device. Available offline in Audio options.')
    } catch (e) {
      if (!signal.aborted) {
        if (remote) {
          try {
            localStorage.setItem('macIssue/' + d.id, message(e).slice(0, 300))
          } catch {
            /* Storage may be full. */
          }
        }
        notify('Could not prepare audio. ' + message(e))
        if (remote && !pendingMac()) {
          const draft = await pendingLocal()
          if (draft && draft.docId === d.id && !signal.aborted) {
            running.current = null
            void prepare(d, draft.voice, false, undefined, draft.paper, draft.next)
          }
        }
      }
    } finally {
      finished = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', stayAwake)
      void lock?.release()
      if (!signal.aborted) clearProgress()
    }
  }
  async function audioSource(d: RecordInfo, key?: string, remove = false) {
    if (!remove && key === d.activeRecording) {
      if (reader !== d.id) open(d, true)
      else {
        close()
        if (player.get().status === 'paused') await player.play()
      }
      return
    }
    const loaded = !remove && key ? await trackFor(d, key) : undefined
    if (!remove && key && !loaded) throw Error('Recording unavailable.')
    const changes = await changeTrack(d.id, key, remove)
    const changed = d.activeRecording !== changes.activeRecording
    const state = player.get()
    const here = state.id === d.id
    patch(
      d.id,
      { ...changes, ...(changed && here ? { pos: state.index, offset: undefined } : {}) },
      false,
    )
    const saved = latest.current.find((x) => x.id === d.id)
    if (!saved) return
    if (remove) {
      if (here && changed) await player.select(saved, false, true)
      return
    }
    if (reader !== d.id) {
      history.pushState({ reader: d.id }, '', '#read/' + d.id)
      setReader(d.id)
      patch(d.id, { last: Date.now() })
    }
    close()
    await player.select(saved, true, true, loaded)
  }
  if (fatal)
    return (
      <main className="empty">
        <h2>Could not open your library</h2>
        <p>{fatal}</p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    )
  if (!loaded)
    return (
      <main className="splash">
        <Brand />
        <Busy />
      </main>
    )
  const waiting = prep && !prep.remote && synth.recordingQueued
  const finishing = prep?.remote && prep.done >= 1
  const percent = prep && prep.done > 0 && prep.done < 0.01 ? '<1' : Math.floor((prep?.done || 0) * 100)
  const ring = prep && (
    <button
      className="prep"
      aria-label={expanded ? 'Minimize audio progress' : 'Show audio progress'}
      title={prep.stage + (waiting ? ' · Waiting for live audio' : '')}
      aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15" />
        <circle
          cx="18"
          cy="18"
          r="15"
          pathLength="100"
          strokeDasharray={Math.max(2, prep.done * 100) + ' 100'}
        />
      </svg>
      <span>{finishing ? '…' : prep.done ? percent + '%' : prep.remote ? 'Mac' : '…'}</span>
    </button>
  )
  const details = prep && expanded && (
    <div className="prep-details controls">
      <button className="grow" onClick={() => setExpanded(false)}>
        <b>{prep.stage}</b>
        {waiting && (
          <small>
            {now.status === 'paused'
              ? 'Finishing the current voice request…'
              : 'Live audio first. Pause playback to prioritize recording.'}
          </small>
        )}
        <small>
          {!finishing && percent + '% · '}
          {prep.elapsed}s · {prep.hint}
        </small>
        <progress value={finishing ? undefined : prep.done || undefined} max={1} />
      </button>
      <IconButton label="Cancel preparation" onClick={prep.cancel}>
        <X />
      </IconButton>
    </div>
  )
  const toast = notification && (
    <button className="toast" role="status" onClick={() => notify('')}>
      {notification}
      <X />
    </button>
  )
  return (
    <div className={'app ' + (doc ? 'reading' : '') + (panel ? ' nav-open' : '')}>
      {!doc && (
        <>
          <div className="mobile-bar line">
            <IconButton label="Open menu" onClick={() => setPanel(true)}>
              <MenuIcon />
            </IconButton>
            <Brand />
            <IconButton label="Settings" onClick={() => show('settings')}>
              <Settings2 />
            </IconButton>
          </div>
          {panel && <button className="shade" aria-label="Close menu" onClick={() => setPanel(false)} />}
          <aside>
            <button
              className="logo"
              onClick={() => {
                setSection('Library')
                setPanel(false)
              }}
            >
              <Brand />
            </button>
            <nav>
              {links.map(([name, Icon]) => (
                <button
                  className={section === name ? 'active' : ''}
                  key={name}
                  onClick={() => {
                    setSection(name)
                    setPanel(false)
                  }}
                >
                  <Icon />
                  {name}
                </button>
              ))}
            </nav>
            <div className="side-tail">
              <button onClick={() => show('models')}>
                <HardDriveDownload />
                Offline models
              </button>
              <button onClick={() => show('settings')}>
                <Settings2 />
                Settings
              </button>
              <div className="connection">
                {offline === 'Offline ready' ? (
                  <CheckCircle2 />
                ) : offline.startsWith('Saving') ? (
                  <Busy />
                ) : (
                  <CloudOff />
                )}
                {offline}
              </div>
            </div>
          </aside>
          <main className="home">
            {prep && (
              <div className="line library-progress">
                {ring}
                {details}
              </div>
            )}
            <Library
              key={section}
              docs={docs}
              receive={add}
              section={section}
              now={now}
              open={open}
              toggle={() => player.toggle()}
              add={() => show('add')}
              menu={(d) => show('menu', d)}
              favorite={(d) => patch(d.id, { favorite: !d.favorite })}
            />
            {playing && (
              <div className="mini controls">
                <button onClick={() => open(playing)}>
                  <Cover doc={playing} />
                  <strong>{playing.title}</strong>
                </button>
                <IconButton
                  label={now.status === 'paused' ? 'Resume playback' : 'Pause playback'}
                  onClick={() => player.toggle()}
                >
                  {now.status === 'paused' ? <Play /> : now.status === 'loading' ? <Busy /> : <Pause />}
                </IconButton>
                <IconButton
                  label="Close player"
                  onClick={() => {
                    player.pause()
                    player.close()
                  }}
                >
                  <X />
                </IconButton>
              </div>
            )}
          </main>
        </>
      )}
      {doc && (
        <Reader
          key={doc.id}
          ring={ring}
          details={details}
          doc={doc}
          now={now}
          back={back}
          continuous={continuous}
          font={font}
          action={(a) => show(a)}
        />
      )}
      {((update.installing && modal !== 'settings') || (update.show && !modal && !panel)) && (
        <Updates update={update} />
      )}
      {incoming && (
        <Review
          {...incoming}
          close={() => setIncoming(undefined)}
          save={async (match, replace, choice) => {
            if (match && running.current?.id === match.doc.id)
              throw Error('Finish preparing audio for this document first.')
            if (match && player.get().id === match.doc.id) player.close()
            const saved = await installTransfer(incoming.input, match, replace, choice)
            publish([saved, ...latest.current.filter((d) => d.id !== saved.id)])
            setIncoming(undefined)
            setSection('Library')
            open(saved)
          }}
        />
      )}
      {modal === 'add' && <Importer close={close} done={add} />}
      {modal === 'models' && (
        <Models close={close} installed={packs} offline={offline} changed={packChanged} />
      )}
      {modal === 'settings' && (
        <Settings
          close={close}
          font={font}
          resize={setFont}
          theme={theme}
          setTheme={(v) => {
            localStorage.setItem('appearance', v)
            setTheme(v)
          }}
          continuous={continuous}
          setContinuous={setContinuous}
          nightPDF={nightPDF}
          setNightPDF={setNightPDF}
          update={update}
          offline={offline}
          models={() => show('models')}
        />
      )}
      {modal === 'timer' && (
        <TimerDialog
          close={close}
          until={until}
          start={(n) => setUntil(n ? Date.now() + n * 60000 : 0)}
        />
      )}
      {modal === 'speed' && <SpeedDialog close={close} />}
      {subject && (
        <>
          {modal === 'menu' && (
            <Menu
              doc={subject}
              close={close}
              open={() => open(subject)}
              patch={(p) => patch(subject.id, p)}
              remove={() => remove(subject)}
              audio={() => show('audio', subject)}
            />
          )}
          {modal === 'mark' && (
            <MarkDialog
              doc={subject}
              close={close}
              index={markIndex}
              patch={(p) => patch(subject.id, p)}
            />
          )}
          {(modal === 'audio' || modal === 'mac') && (
            <AudioOptions
              macOnly={modal === 'mac'}
              doc={subject}
              close={close}
              prep={prep}
              installed={packs.voice}
              models={() => show('models')}
              prepare={(voice, remote, paper) => prepare(subject, voice, remote, undefined, paper)}
              source={(key, remove) => audioSource(subject, key, remove)}
            />
          )}
          {modal === 'ask' && (
            <Ask
              doc={subject}
              close={close}
              installed={packs.assistant}
              models={() => show('models')}
              save={(chat) => patch(subject.id, { chat })}
              read={(t) =>
                add([
                  { doc: makeDoc(t.question + ' · ' + subject.title, 'Text', parseText(t.answer)) },
                ]).catch((e) => notify(message(e)))
              }
            />
          )}
        </>
      )}
      {doc && listening ? (
        <ListeningMode doc={doc} now={now} close={close}>
          {toast}
        </ListeningMode>
      ) : (
        toast
      )}
    </div>
  )
}
