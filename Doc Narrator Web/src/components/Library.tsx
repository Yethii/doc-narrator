import { memo, useState } from 'react'
import {
  Play,
  Pause,
  Headphones,
  ChevronDown,
  Heart,
  Bookmark,
  Ellipsis,
  Search,
  Plus,
  LayoutGrid,
  List,
  ArrowDownWideNarrow,
  BookOpen,
  FilePlus2,
  Volume2,
  AudioLines,
  Check,
  X,
} from 'lucide-react'
import { Choice, IconButton, Busy } from './Common'
import { Receive } from './Receive'
import { fileSize, type Imported, progressOf, seconds, clock, type RecordInfo } from '../data/store'
import type { PlayerView } from '../audio/player'
import { voiceName } from '../audio/voice'

import './Library.css'

// The narrow jacket and the wide player share one illustration. Use the stored
// document ID so imports keep their art through renames and reordering.
const Jacket = memo(function Jacket({ id, wide = false }: { id: string; wide?: boolean }) {
  const seed = Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0)
  const sample = /^sample-([0-3])$/.exec(id)
  const scene = sample ? Number(sample[1]) : seed % 4
  const palette = sample ? scene : (seed >>> 5) % 6
  const sun = sample ? 190 : 171 + ((seed >>> 10) % 40)
  return (
    <span aria-hidden="true" className={'jacket ink-' + palette + (wide ? ' panorama' : '')}>
      <svg viewBox={wide ? '0 0 300 200' : '119 0 150 200'} preserveAspectRatio="xMidYMid slice">
        <g fill="var(--paper)">
          <circle cx={sun} cy="73" r="39" />
          <circle
            cx={sun}
            cy="73"
            r="48"
            fill="none"
            stroke="currentColor"
            opacity=".42"
            strokeWidth=".7"
          />
          <path
            d="M145 24v10m-5-5h10m96 6v14m-7-7h14m-25-27v6m-3-3h6m-101 47v6m-3-3h6"
            stroke="currentColor"
          />
        </g>
        <path fill="var(--ridge)" d="M0 124L91 92 117 102 147 88 183 112 225 86 247 94 300 65V200H0Z" />
        {scene === 0 ? (
          <>
            <path fill="var(--middle)" d="M0 101L123 116 162 102 183 116 300 111V200H0Z" />
            <path
              fill="var(--paper)"
              d="M179 118h28l-18 2zm-10 5h37l-25 2zm12 6h32l-25 2zm-16 7h38l-12 2zm14 6h27l-17 2zm-19 8h46l-31 2zm14 8h23l-14 2z"
            />
            <path
              fill="var(--near)"
              d="M300 85L252 106 218 111 205 120 265 125 230 128 216 135 300 134ZM0 128L130 135 153 149 165 164 220 175 300 151V200H0Z"
            />
            <path fill="var(--paper)" d="M223 110l4-34h8l4 32z" />
            <path
              fill="var(--near)"
              d="M224 77h14v-3h-14zm0-10h14l-7-6zm2 0h2v7h-2zm8 0h2v7h-2zm-5 17h3v6h-3zm-1 16h4v10h-4z"
            />
            <path fill="var(--paper)" d="M228 68h6v6h-6z" />
          </>
        ) : scene === 1 ? (
          <g fill="var(--near)">
            <path d="M0 86Q144 109 186 174Q226 117 300 100V200H0Z" />
            {[0, 1, 2].map((i) => (
              <g
                key={i}
                transform={
                  [
                    'translate(151 194) rotate(8)',
                    'translate(197 205) rotate(28)',
                    'translate(182 225) rotate(-20)',
                  ][i]
                }
                fill={i === 2 ? 'var(--near)' : 'var(--middle)'}
              >
                <path d="M-2 0V-105H1V0ZM0-85Q-34-83-33-115Q-1-109 0-85M0-65Q36-73 35-101Q5-91 0-65M0-43Q-33-41-39-73Q-6-73 0-43M0-26Q27-56 42-50Q38-19 0-26M0-97Q-19-123 2-140Q19-115 0-97" />
              </g>
            ))}
          </g>
        ) : (
          <>
            <path fill="var(--middle)" d="M0 137L105 83 161 124 207 93 243 115 300 75V200H0Z" />
            <path fill="var(--near)" d="M0 96L113 112 169 150 217 126 300 145V200H0Z" />
            {scene === 2 ? (
              <path
                fill="var(--paper)"
                d="M203 135Q126 158 192 172T158 200H222Q263 180 202 166T203 135"
              />
            ) : (
              <g fill="var(--near)">
                <path d="M185 148V122a28 28 0 0 1 56 0v23Z" />
                <path d="M216 103l17-33 10 6-18 31Z" />
                <path stroke="var(--paper)" d="M185 121h56m-31-27q-13 10-13 27" fill="none" />
              </g>
            )}
          </>
        )}
      </svg>
    </span>
  )
})

export type Section = 'Library' | 'Favorites' | 'Bookmarks' | 'Saved audio'
export type Open = (doc: RecordInfo, play?: boolean, index?: number) => void
type Props = {
  receive: (items: Imported[]) => Promise<void>
  docs: RecordInfo[]
  section: Section
  now: PlayerView
  open: Open
  toggle: () => void
  add: () => void
  menu: (d: RecordInfo) => void
  favorite: (d: RecordInfo) => void
}
export function Library({ receive, docs, section, now, open, toggle, add, menu, favorite }: Props) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState(localStorage.getItem('sort') || 'recent')
  const [grid, setGrid] = useState(localStorage.getItem('layout') === 'grid')
  const [unfinished, setUnfinished] = useState(false)
  const [downloaded, setDownloaded] = useState(false)
  const [format, setFormat] = useState('')
  const formats = [...new Set(docs.map((d) => d.kind))].sort()
  const filtering = unfinished || downloaded || !!format
  function clearFilters() {
    setUnfinished(false)
    setDownloaded(false)
    setFormat('')
  }
  const q = query.trim().toLowerCase()
  const filtered = docs.filter(
    (d) =>
      (section === 'Library' ||
        (section === 'Favorites' && d.favorite) ||
        (section === 'Bookmarks' && d.marks.length) ||
        (section === 'Saved audio' && !!d.recordings?.length)) &&
      (!unfinished || (d.kind !== 'File' && !d.finished)) &&
      (!downloaded || !!d.recordings?.length) &&
      (!format || format === d.kind) &&
      (!q ||
        d.title.toLowerCase().includes(q) ||
        d.sourceName?.toLowerCase().includes(q) ||
        d.parts.some((p) => p.text.toLowerCase().includes(q)) ||
        d.marks.some((m) => m.note.toLowerCase().includes(q))),
  )
  const recent = docs
    .filter((d) => d.kind !== 'File')
    .sort((a, b) => (b.last || b.created) - (a.last || a.created))
  const featured =
    recent.find((d) => d.id === now.id) ||
    recent.find((d) => !d.finished && (d.last || d.pos)) ||
    recent[0]
  filtered.sort((a, b) =>
    sort === 'title'
      ? a.title.localeCompare(b.title)
      : sort === 'added'
        ? b.created - a.created
        : sort === 'length'
          ? seconds(b) - seconds(a)
          : (b.last || b.created) - (a.last || a.created),
  )
  const showFeature = featured && section === 'Library' && !q && !filtering
  const isCurrent = (d: RecordInfo) => now.id === d.id && now.status !== 'paused'
  const action = (d: RecordInfo) => (isCurrent(d) ? toggle() : open(d, true))
  const icon = (d: RecordInfo) =>
    isCurrent(d) ? (
      now.status === 'loading' ? (
        <Busy />
      ) : (
        <Pause fill="currentColor" />
      )
    ) : (
      <Play fill="currentColor" />
    )
  const label = (d: RecordInfo) =>
    isCurrent(d) ? 'Pause' : d.finished ? 'Play again' : d.last || d.pos ? 'Resume' : 'Play'
  const layout = (value: boolean) => {
    localStorage.setItem('layout', value ? 'grid' : 'list')
    setGrid(value)
  }
  return (
    <div className="library wrap">
      <div className="library-head line">
        <h1>{section}</h1>
        <div className="search">
          <Search />
          <input
            aria-label="Search documents"
            placeholder="Search documents"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <IconButton label="Clear search" onClick={() => setQuery('')}>
              <X />
            </IconButton>
          )}
        </div>
        <button className="primary add" aria-label="Add document" onClick={add}>
          <Plus />
          Add document
        </button>
      </div>
      {section === 'Library' && <Receive done={receive} choose={add} />}
      {showFeature && (
        <section className="feature">
          <Jacket id={featured.id} wide />
          <div className="feature-copy">
            <div className="eyebrow">
              <Headphones />
              {isCurrent(featured)
                ? 'Now playing'
                : featured.finished
                  ? 'Listen again'
                  : featured.last || featured.pos
                    ? 'Continue listening'
                    : featured.starter
                      ? 'Featured listen'
                      : 'Ready to read'}
            </div>
            <h2>
              <button onClick={() => open(featured)}>{featured.title}</button>
            </h2>
            <div className="meta">
              {featured.starter ? 'Sample ' + (featured.art === 2 ? 'guide' : 'story') : featured.kind}
              <b /> {Math.max(1, Math.round(seconds(featured) / 60))} min
              {featured.audioVoice && (
                <>
                  <b />
                  <AudioLines />
                  <span className="featured-voice">{voiceName(featured.audioVoice)}</span>
                </>
              )}
            </div>
            {(featured.pos > 0 || featured.finished) && (
              <div className="resume-progress">
                <div className="meter">
                  <span style={{ width: progressOf(featured) + '%' }} />
                </div>
                {progressOf(featured)}%
              </div>
            )}
            <div className="feature-actions">
              <button className="primary" onClick={() => action(featured)}>
                {icon(featured)}
                {label(featured) === 'Play' ? 'Play now' : label(featured)}
              </button>
              <button className="text-link" aria-label="Open reader" onClick={() => open(featured)}>
                <BookOpen />
                Open reader
              </button>
            </div>
          </div>
        </section>
      )}
      {section === 'Library' && docs.length > 0 && (
        <div role="group" aria-label="Filter documents" className="quick-filters">
          <button aria-pressed={!filtering} onClick={clearFilters}>
            All
          </button>
          <button aria-pressed={unfinished} onClick={() => setUnfinished(!unfinished)}>
            Unfinished
          </button>
          <button
            aria-pressed={downloaded}
            onClick={() => setDownloaded(!downloaded)}
            title="Documents with saved audio"
          >
            Downloaded
          </button>
          <label className={format ? 'filtered' : ''}>
            {format || 'Format'} <ChevronDown />
            <select
              aria-label="Filter by format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
            >
              <option value="">All formats</option>
              {formats.map((kind) => (
                <option key={kind}>{kind}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="line subhead">
        <h2 aria-live="polite">
          {q
            ? 'Search results'
            : section === 'Bookmarks'
              ? 'Saved passages'
              : section === 'Library'
                ? filtering
                  ? 'Documents'
                  : 'All documents'
                : section === 'Favorites'
                  ? 'Favorite documents'
                  : 'Prepared for listening'}{' '}
          <small>
            {section === 'Bookmarks'
              ? filtered.reduce((s, d) => s + d.marks.length, 0)
              : filtered.length}
          </small>
        </h2>
        <Choice
          label="Sort documents"
          icon={<ArrowDownWideNarrow />}
          value={sort}
          onChange={(v) => {
            setSort(v)
            localStorage.setItem('sort', v)
          }}
        >
          <option value="recent">Recent</option>
          <option value="added">Date added</option>
          <option value="title">Title</option>
          <option value="length">Longest</option>
        </Choice>
        {section !== 'Bookmarks' && (
          <div className="layout">
            <IconButton label="List view" active={!grid} onClick={() => layout(false)}>
              <List />
            </IconButton>
            <IconButton label="Grid view" active={grid} onClick={() => layout(true)}>
              <LayoutGrid />
            </IconButton>
          </div>
        )}
      </div>
      {!filtered.length && (
        <div className="empty">
          {q || filtering ? (
            <Search />
          ) : section === 'Bookmarks' ? (
            <Bookmark />
          ) : section === 'Favorites' ? (
            <Heart />
          ) : section === 'Saved audio' ? (
            <Headphones />
          ) : (
            <FilePlus2 />
          )}
          <h2>
            {q || filtering
              ? 'No matching documents'
              : section === 'Library'
                ? 'Add your first document'
                : 'Nothing saved yet'}
          </h2>
          <p>
            {filtering
              ? 'Try another format or clear the filters.'
              : q
                ? 'Try a word from the title or the text.'
                : section === 'Library'
                  ? 'Open a PDF, import a file or paste text to start reading.'
                  : section === 'Bookmarks'
                    ? 'Bookmark a sentence in the reader to find it here.'
                    : section === 'Favorites'
                      ? 'Select the heart next to a document to save it here.'
                      : 'Choose Prepare audio in the reader to save a full recording.'}
          </p>
          {filtering && (
            <button className="soft-btn" onClick={clearFilters}>
              Clear filters
            </button>
          )}
          {section === 'Library' && !q && !filtering && (
            <button className="primary" onClick={add}>
              <Plus />
              Add document
            </button>
          )}
        </div>
      )}
      {section === 'Bookmarks' ? (
        filtered.map((d) =>
          d.marks.map((m) => (
            <button className="mark-row" key={d.id + m.index} onClick={() => open(d, false, m.index)}>
              <Jacket id={d.id} />
              <div>
                <strong>
                  {d.title} · {m.index + 1}
                </strong>
                <p>{d.parts[m.index].text}</p>
                {m.note && <small>{m.note}</small>}
              </div>
            </button>
          )),
        )
      ) : (
        <div className={grid ? 'cards' : 'rows'}>
          {filtered.map((d) => {
            const pct = progressOf(d)
            return (
              <div key={d.id} className={'doc-row ' + (isCurrent(d) ? 'is-playing' : '')}>
                <button className="doc-open" onClick={() => open(d)}>
                  <Jacket id={d.id} />
                  <span className="doc-info">
                    <strong>
                      {isCurrent(d) && <Volume2 />}
                      {d.title}
                    </strong>
                    <span className="meta">
                      {d.kind}
                      {pct > 0 && (
                        <span className="compact-progress">{d.finished ? 'Finished' : pct + '%'}</span>
                      )}
                      {d.sourceBytes !== undefined && (
                        <>
                          <b />
                          {fileSize(d.sourceBytes)}
                        </>
                      )}
                      {d.kind === 'File' ? (
                        <>
                          <b />
                          Copy only
                        </>
                      ) : (
                        <>
                          <b />
                          {d.pageCount
                            ? d.pageCount + ' page' + (d.pageCount === 1 ? '' : 's')
                            : ' ' +
                              d.parts
                                .map((p) => p.text)
                                .join(' ')
                                .split(/\s+/)
                                .length.toLocaleString() +
                              ' words'}
                          <b />
                          {clock(seconds(d))}
                        </>
                      )}
                      {!!d.recordings?.length && (
                        <span
                          title="Audio saved"
                          role="img"
                          aria-label="Audio saved"
                          className="saved-icon"
                        >
                          <Headphones />
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {d.kind !== 'File' && (
                  <div className="row-progress">
                    <div className="meter">
                      <span style={{ width: pct + '%' }} />
                    </div>
                    {d.finished ? <Check /> : <span>{pct}%</span>}
                  </div>
                )}
                <div className="row-tools">
                  <IconButton
                    label={(d.favorite ? 'Unfavorite ' : 'Favorite ') + d.title}
                    extra="heart"
                    active={d.favorite}
                    onClick={() => favorite(d)}
                  >
                    <Heart fill={d.favorite ? 'currentColor' : 'none'} />
                  </IconButton>
                  {d.kind !== 'File' && (
                    <IconButton
                      label={label(d) + ' ' + d.title}
                      extra="row-play"
                      onClick={() => action(d)}
                    >
                      {icon(d)}
                    </IconButton>
                  )}
                  <IconButton label={'More options for ' + d.title} onClick={() => menu(d)}>
                    <Ellipsis />
                  </IconButton>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
