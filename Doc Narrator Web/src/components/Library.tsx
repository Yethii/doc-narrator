import { useState } from 'react'
import {
  Play,
  Pause,
  Headphones,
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
import { Choice, IconButton, Cover, Busy } from './Common'
import { Receive } from './Receive'
import { fileSize, type Imported, progressOf, seconds, clock, type RecordInfo } from '../data/store'
import type { PlayerView } from '../audio/player'
import { voiceName } from '../audio/voice'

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
  const q = query.trim().toLowerCase()
  const filtered = docs.filter(
    (d) =>
      (section === 'Library' ||
        (section === 'Favorites' && d.favorite) ||
        (section === 'Bookmarks' && d.marks.length) ||
        (section === 'Saved audio' && !!d.recordings?.length)) &&
      (!q ||
        d.title.toLowerCase().includes(q) ||
        d.sourceName?.toLowerCase().includes(q) ||
        d.parts.some((p) => p.text.toLowerCase().includes(q)) ||
        d.marks.some((m) => m.note.toLowerCase().includes(q))),
  )
  const featured =
    docs.find((d) => d.id === now.id) ||
    docs
      .filter((d) => d.kind !== 'File')
      .sort((a, b) => (b.last || b.created) - (a.last || a.created))[0]
  filtered.sort((a, b) =>
    sort === 'title'
      ? a.title.localeCompare(b.title)
      : sort === 'added'
        ? b.created - a.created
        : sort === 'length'
          ? seconds(b) - seconds(a)
          : (b.last || b.created) - (a.last || a.created),
  )
  const showFeature = featured && section === 'Library' && !q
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
        <button className="primary add" onClick={add}>
          <Plus />
          Add document
        </button>
      </div>
      {section === 'Library' && <Receive done={receive} choose={add} />}
      {showFeature && (
        <section className="feature">
          <div className="feature-copy">
            <div className="eyebrow">
              <Headphones />
              {isCurrent(featured)
                ? 'Now playing'
                : featured.finished
                  ? 'Listen again'
                  : featured.last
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
                  {voiceName(featured.audioVoice)}
                </>
              )}
            </div>
            <div className="feature-actions">
              <button className="primary" onClick={() => action(featured)}>
                {icon(featured)}
                {label(featured) === 'Play' ? 'Play now' : label(featured)}
              </button>
              <button className="text-link" onClick={() => open(featured)}>
                <BookOpen />
                Open reader
              </button>
            </div>
          </div>
        </section>
      )}
      <div className="line subhead">
        <h2>
          {q
            ? 'Search results'
            : section === 'Bookmarks'
              ? 'Saved passages'
              : section === 'Library'
                ? 'All documents'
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
          {q ? (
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
            {q
              ? 'No matching documents'
              : section === 'Library'
                ? 'Add your first document'
                : 'Nothing saved yet'}
          </h2>
          <p>
            {q
              ? 'Try a word from the title or the text.'
              : section === 'Library'
                ? 'Open a PDF, import a file or paste text to start reading.'
                : section === 'Bookmarks'
                  ? 'Bookmark a sentence in the reader to find it here.'
                  : section === 'Favorites'
                    ? 'Select the heart next to a document to save it here.'
                    : 'Choose Prepare audio in the reader to save a full recording.'}
          </p>
          {section === 'Library' && !q && (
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
              <Cover doc={d} />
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
              <div key={d.id} className={'doc-row ' + (isCurrent(d) ? 'listening' : '')}>
                <button className="doc-open" onClick={() => open(d)}>
                  <Cover doc={d} />
                  <span className="doc-info">
                    <strong>
                      {isCurrent(d) && <Volume2 />}
                      {d.title}
                    </strong>
                    <span className="meta">
                      {d.kind}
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
                        <span title="Audio saved" className="saved-icon">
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
