import { type ReactNode, Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Search,
  Ellipsis,
  BookOpen,
  FileText,
  AudioLines,
  Sparkles,
  Type,
  X,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  ListMusic,
  Monitor,
  Timer,
} from 'lucide-react'
import { clock, type RecordInfo } from '../data/store'
import { player, type PlayerView } from '../audio/player'
import { voiceName } from '../audio/voice'
import { Busy, IconButton, Dialog, Choice } from './Common'
const PDF = lazy(() => import('./PdfPage'))
export type ReaderAction = 'mac' | 'audio' | 'menu' | 'ask' | 'mark' | 'settings' | 'speed' | 'timer'
type Props = {
  ring?: ReactNode
  details?: ReactNode
  doc: RecordInfo
  now: PlayerView
  back: () => void
  action: (v: ReaderAction) => void
  continuous: boolean
  font: number
}
export function Reader({ ring, details, doc, now, back, action, font, continuous }: Props) {
  const [pdf, setPdf] = useState(doc.kind === 'PDF')
  const [page, setPage] = useState(doc.parts[doc.pos]?.page || 1)
  const [target, setTarget] = useState({ page, focus: true })
  function go(n: number, focus = false) {
    setPage(n)
    setTarget({ page: n, focus })
  }
  const lastLayout = useRef(continuous)
  useEffect(() => {
    if (lastLayout.current !== continuous) {
      lastLayout.current = continuous
      go(page)
    }
  }, [continuous, page])
  const [find, setFind] = useState(false),
    [q, setQ] = useState('')
  const [match, setMatch] = useState(0)
  const index = now.id === doc.id ? now.index : doc.pos
  const active = doc.parts[index] || doc.parts[0]
  const hits = useMemo(
    () =>
      !q.trim()
        ? []
        : doc.parts
            .map((s, i) => (s.text.toLowerCase().includes(q.toLowerCase().trim()) ? i : -1))
            .filter((i) => i >= 0),
    [q, doc.parts],
  )
  const blocks = useMemo(() => {
    const grouped: number[][] = []
    doc.parts.forEach((s, i) => {
      if (!i || doc.parts[i - 1].block !== s.block) grouped.push([])
      grouped.at(-1)!.push(i)
    })
    return grouped
  }, [doc.parts])
  const headings = useMemo(
    () => (doc.kind === 'EPUB' ? blocks.filter(([i]) => doc.parts[i].type === 'heading') : []),
    [blocks, doc.kind, doc.parts],
  )
  const currentHeading = headings.findLast(([i]) => i <= index)?.[0] ?? 0
  const marked = doc.marks.some((m) => m.index === index)
  const pane = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (pdf) {
      go(active.page || 1, true)
      return
    }
    const el = pane.current?.querySelector<HTMLElement>('[data-current="true"]')
    if (!el || !pane.current) return
    const box = el.getBoundingClientRect(),
      viewport = pane.current.getBoundingClientRect()
    if (box.top < viewport.top + 10 || box.bottom > viewport.bottom - 36)
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [index, pdf, active.page])
  const seekHit = (n: number) => {
    if (!hits.length) return
    const next = (n + hits.length) % hits.length
    setMatch(next)
    player.jump(hits[next], false)
    if (pdf) go(doc.parts[hits[next]].page || 1, true)
  }
  return (
    <section className="reader">
      <header className="reader-nav line">
        <button className="back text-link" onClick={back}>
          <ChevronLeft />
          <span>Library</span>
        </button>
        <strong>{doc.title}</strong>
        {ring}
        <div className="controls">
          <IconButton label="Find in document" active={find} onClick={() => setFind(!find)}>
            <Search />
          </IconButton>
          <IconButton label="Reading settings" onClick={() => action('settings')}>
            <Type />
          </IconButton>
          <IconButton
            label={marked ? 'Edit bookmark' : 'Bookmark sentence'}
            active={marked}
            onClick={() => action('mark')}
          >
            <Bookmark fill={marked ? 'currentColor' : 'none'} />
          </IconButton>
          <button className="soft-btn ask" onClick={() => action('ask')} aria-label="Ask document">
            <Sparkles />
            <span>Ask</span>
          </button>
          <IconButton label="Document options" onClick={() => action('menu')}>
            <Ellipsis />
          </IconButton>
        </div>
      </header>
      {details}
      {find && (
        <div className="find-bar controls">
          <input
            autoFocus
            placeholder="Find in document"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setMatch(-1)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') seekHit(match + 1)
              if (e.key === 'Escape') setFind(false)
            }}
          />
          <small>
            {hits.length
              ? match < 0
                ? hits.length + ' found'
                : match + 1 + ' of ' + hits.length
              : 'No matches'}
          </small>
          <IconButton label="Previous match" onClick={() => seekHit(match - 1)}>
            <ChevronLeft />
          </IconButton>
          <IconButton label="Next match" onClick={() => seekHit(match + 1)}>
            <ChevronRight />
          </IconButton>
          <IconButton label="Close search" onClick={() => setFind(false)}>
            <X />
          </IconButton>
        </div>
      )}
      {headings.length > 0 && (
        <div className="pdf-bar controls">
          <BookOpen size={16} />
          <Choice
            label="Chapter"
            value={String(currentHeading)}
            onChange={(v) => player.jump(Number(v), false)}
          >
            {headings[0][0] > 0 && <option value="0">Beginning</option>}
            {headings.map((group) => (
              <option key={group[0]} value={group[0]}>
                {group.map((i) => doc.parts[i].text).join(' ')}
              </option>
            ))}
          </Choice>
        </div>
      )}
      {doc.kind === 'PDF' && (
        <div className="pdf-bar controls">
          <button className="soft-btn" onClick={() => setPdf(!pdf)}>
            {pdf ? <BookOpen /> : <FileText />}
            {pdf ? 'Open reading view' : 'Open original PDF'}
          </button>
          {pdf && (
            <>
              <IconButton label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}>
                <ChevronLeft />
              </IconButton>
              <Choice label="Page" value={String(page)} onChange={(v) => go(Number(v))}>
                {Array.from({ length: doc.pageCount! }, (_, i) => (
                  <option value={i + 1} key={i}>
                    Page {i + 1} of {doc.pageCount}
                  </option>
                ))}
              </Choice>
              <IconButton
                label="Next page"
                disabled={page >= doc.pageCount!}
                onClick={() => go(page + 1)}
              >
                <ChevronRight />
              </IconButton>
            </>
          )}
        </div>
      )}
      <div className={'pages ' + (pdf ? 'original' : '')} ref={pane}>
        {pdf ? (
          <Suspense fallback={<Busy />}>
            <PDF
              doc={doc}
              target={target}
              continuous={continuous}
              onPage={setPage}
              index={index}
              jump={(i) => player.jump(i, true)}
            />
          </Suspense>
        ) : (
          <article className="prose" style={{ fontSize: font + 'px' }}>
            <div className="eyebrow">
              {doc.kind} <span>·</span> {doc.parts.length} sentences
            </div>
            <h1>{doc.title}</h1>
            {blocks.map((group) => (
              <p key={group[0]} className={doc.parts[group[0]].type}>
                {group.map((i) => (
                  <Fragment key={i}>
                    <span
                      className={
                        'sentence ' +
                        (now.status === 'loading' ? 'buffering ' : '') +
                        (find && hits.includes(i) ? 'hit ' : '') +
                        (doc.marks.some((m) => m.index === i) ? 'annotated' : '')
                      }
                      data-current={i === index}
                      data-index={i}
                      role="button"
                      tabIndex={i === index ? 0 : -1}
                      onClick={() => {
                        if (!window.getSelection()?.toString()) player.jump(i, true)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') player.jump(i, true)
                      }}
                    >
                      {doc.parts[i].text}
                    </span>{' '}
                  </Fragment>
                ))}
              </p>
            ))}
          </article>
        )}
      </div>
      <footer className="player">
        <div className="timeline">
          <span>{clock(now.elapsed)}</span>
          <input
            type="range"
            min={0}
            max={now.total || 1}
            step=".1"
            value={Math.min(now.elapsed, now.total)}
            aria-label="Playback position"
            style={{
              background:
                'linear-gradient(to right,var(--accent) ' +
                (100 * now.elapsed) / (now.total || 1) +
                '%,var(--border) 0)',
            }}
            onChange={(e) => player.seek(+e.target.value)}
          />
          <span>{clock(now.total)}</span>
        </div>
        <div className="player-controls">
          <button
            className="voice-btn"
            onClick={() => action('audio')}
            aria-label="Voice and saved audio"
          >
            <AudioLines />
            <span>
              <strong>{voiceName(doc.audioVoice || player.voice)}</strong>
              <small>{doc.audioVoice ? 'Saved audio' : 'Live'}</small>
            </span>
          </button>
          <div className="transport controls">
            <IconButton label="Previous sentence" onClick={() => player.skip(-1)}>
              <SkipBack fill="currentColor" />
            </IconButton>
            <IconButton
              label={now.status === 'paused' ? 'Play' : 'Pause'}
              extra="play-main"
              onClick={() => player.toggle()}
            >
              {now.status === 'loading' ? (
                <Busy />
              ) : now.status === 'playing' ? (
                <Pause fill="currentColor" />
              ) : (
                <Play fill="currentColor" />
              )}
            </IconButton>
            <IconButton label="Next sentence" onClick={() => player.skip(1)}>
              <SkipForward fill="currentColor" />
            </IconButton>
          </div>
          <div className="right-controls controls">
            <button className="rate" aria-label="Playback speed" onClick={() => action('speed')}>
              {player.speed}×
            </button>
            <IconButton label="Sleep timer" extra="timer" onClick={() => action('timer')}>
              <Timer />
            </IconButton>
          </div>
        </div>
        <div className="status-line">
          <span>
            {now.status === 'loading'
              ? 'Buffering ' + (index + 1) + ' of ' + doc.parts.length
              : 'Sentence ' + (index + 1) + ' of ' + doc.parts.length}
          </span>
          <b>·</b>
          <button onClick={() => action('audio')}>
            <ListMusic />
            {doc.recordings?.length ? (
              'Audio options'
            ) : (
              <>
                <span>Prepare audio</span>
              </>
            )}
          </button>
          {!doc.starter && (
            <button className="mac-action" onClick={() => action('mac')}>
              <Monitor />
              Process on Mac
            </button>
          )}
        </div>
      </footer>
    </section>
  )
}
export function SpeedDialog({ close }: { close: () => void }) {
  return (
    <Dialog title="Playback speed" close={close}>
      <div className="choice-grid">
        {[0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].map((n) => (
          <button
            className={player.speed === n ? 'chosen' : ''}
            key={n}
            onClick={() => {
              player.setSpeed(n)
              close()
            }}
          >
            {n}×
          </button>
        ))}
      </div>
    </Dialog>
  )
}
