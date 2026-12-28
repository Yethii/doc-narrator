import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, CornerUpLeft, ListTree, Search, X } from 'lucide-react'
import { player } from '../audio/player'
import type { RecordInfo, Segment } from '../data/store'
import { IconButton } from './Common'
import './navigator.css'

type Entry = { index: number; label: string; text: string }
type Place = { index: number; recording?: string; elapsed?: number }
const batch = 40

function outline(parts: Segment[]) {
  const rows: Entry[] = []
  let heading = ''
  const sections = parts.map((part, index) => {
    if (part.page && part.page !== parts[index - 1]?.page)
      rows.push({ index, label: 'Page ' + part.page, text: part.text })
    if (part.type === 'heading' && parts[index - 1]?.block !== part.block) {
      let end = index + 1
      while (parts[end]?.block === part.block) end++
      heading = parts
        .slice(index, end)
        .map((s) => s.text)
        .join(' ')
      rows.push({ index, label: 'Sentence ' + (index + 1), text: heading })
    }
    return heading
  })
  if (!rows.length) {
    // Provide evenly spaced entry points when the import has no structural headings.
    const step = Math.max(1, Math.ceil(parts.length / 12))
    for (let index = 0; index < parts.length; index += step)
      rows.push({ index, label: 'Sentence ' + (index + 1), text: parts[index].text })
  } else if (rows[0].index > 0) {
    rows.unshift({ index: 0, label: 'Beginning', text: parts[0].text })
  }
  return { rows, sections }
}

function excerpt(text: string, pattern: RegExp) {
  const hit = pattern.exec(text)!
  const start = Math.max(0, hit.index - 50)
  const end = hit.index + hit[0].length
  return (
    <>
      {start > 0 && '…'}
      {text.slice(start, hit.index)}
      <mark>{hit[0]}</mark>
      {text.slice(end, end + 85)}
      {text.length > end + 85 && '…'}
    </>
  )
}

type Props = {
  doc: RecordInfo
  index: number
  open: boolean
  close: () => void
  reveal: (index: number) => void
}

export function Navigator({ doc, index, open, close, reveal }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(batch)
  const [origin, setOrigin] = useState<Place>()
  const [selection, setSelection] = useState<{ hits: number[]; cursor: number }>()
  const { rows, sections } = useMemo(() => outline(doc.parts), [doc.parts])
  const term = query.trim().replace(/\s+/g, ' ')
  const pattern = useMemo(
    () => (term ? new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu') : null),
    [term],
  )
  const hits = useMemo(() => {
    const found: number[] = []
    if (pattern)
      doc.parts.forEach(({ text }, i) => {
        if (pattern.test(text)) found.push(i)
      })
    return found
  }, [pattern, doc.parts])
  const count = pattern ? hits.length : rows.length
  const current = open && !pattern ? rows.findLastIndex((entry) => entry.index <= index) : -1

  useEffect(() => {
    if (!open) return
    const node = dialog.current!
    // Mobile keyboards can shrink the visual viewport without changing dvh.
    const viewport = window.visualViewport
    function fit() {
      if (!viewport || viewport.scale !== 1) return
      node.style.setProperty('--visible-height', viewport.height + 'px')
      node.style.setProperty(
        '--keyboard',
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px',
      )
    }
    fit()
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    node.showModal()
    field.current?.focus()
    field.current?.select()
    return () => {
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      node.close()
    }
  }, [open])

  function jump(destination: number, cursor?: number, matches = hits) {
    const now = player.get()
    if (destination !== index && !origin)
      setOrigin({ index, recording: doc.activeRecording, elapsed: now.ready ? now.elapsed : undefined })
    setSelection(cursor === undefined ? undefined : { hits: matches, cursor })
    if (open) close()
    if (destination !== index) player.jump(destination)
    reveal(destination)
  }
  function cycle(delta: number) {
    if (!selection) return
    const { hits, cursor } = selection
    const next = (cursor + delta + hits.length) % hits.length
    jump(hits[next], next, hits)
  }
  function clear() {
    setOrigin(undefined)
    setSelection(undefined)
  }
  function goBack() {
    if (!origin) return
    if (
      origin.recording &&
      origin.recording === doc.activeRecording &&
      origin.elapsed !== undefined &&
      player.get().ready
    )
      player.seek(origin.elapsed)
    else player.jump(origin.index)
    reveal(origin.index)
    clear()
  }
  const multiple = selection && selection.hits.length > 1
  return (
    <>
      {(origin || multiple) && (
        <nav className="passage-return" aria-label="Document navigation">
          {origin && (
            <button
              className="passage-back"
              onClick={goBack}
              aria-label={'Return to sentence ' + (origin.index + 1)}
            >
              <CornerUpLeft /> Back to {origin.index + 1}
            </button>
          )}
          {multiple && (
            <>
              <IconButton label="Previous match" onClick={() => cycle(-1)}>
                <ChevronLeft />
              </IconButton>
              <small role="status">
                {selection.cursor + 1} of {selection.hits.length}
              </small>
              <IconButton label="Next match" onClick={() => cycle(1)}>
                <ChevronRight />
              </IconButton>
            </>
          )}
          <IconButton label="Dismiss navigation" onClick={clear}>
            <X />
          </IconButton>
        </nav>
      )}
      {open && (
        <dialog
          ref={dialog}
          className="passage-nav"
          aria-label="Find in document"
          onKeyDown={(e) => e.stopPropagation()}
          onCancel={(e) => {
            e.preventDefault()
            close()
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close()
          }}
        >
          <div className="passage-body">
            <header className="line">
              <h2>Find in document</h2>
              <IconButton label="Close search" onClick={close}>
                <X />
              </IconButton>
            </header>
            <div className="passage-field">
              <Search />
              <input
                ref={field}
                aria-label="Find in document"
                placeholder="Search words or phrases"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
                maxLength={320}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(batch)
                }}
                onKeyDown={(e) => {
                  if (!e.nativeEvent.isComposing && e.key === 'Enter' && hits.length) {
                    const cursor = e.shiftKey ? hits.length - 1 : 0
                    jump(hits[cursor], cursor)
                  }
                }}
              />
              {query && (
                <IconButton
                  label="Clear search"
                  onClick={() => {
                    setQuery('')
                    setLimit(batch)
                    field.current?.focus()
                  }}
                >
                  <X />
                </IconButton>
              )}
            </div>
            <div className="passage-summary" role="status">
              {pattern ? (
                count ? (
                  count + (count === 1 ? ' passage' : ' passages')
                ) : (
                  'No matches'
                )
              ) : (
                <>
                  <ListTree /> Document outline
                </>
              )}
              <small>
                Sentence {index + 1} of {doc.parts.length}
              </small>
            </div>
            <div className="passage-list" key={term}>
              {!count && <p>Try a shorter phrase or clear the search to browse the outline.</p>}
              {Array.from({ length: Math.min(count, limit) }, (_, n) => {
                const i = pattern ? hits[n] : rows[n].index
                const part = doc.parts[i]
                const here = pattern ? i === index : n === current
                const context = part.page ? 'Page ' + part.page : sections[i]
                return (
                  <button
                    key={n}
                    className="passage-row"
                    aria-current={here ? 'location' : undefined}
                    onClick={() => jump(i, pattern ? n : undefined)}
                  >
                    <span>
                      <small>
                        {pattern
                          ? [context, 'Sentence ' + (i + 1)].filter(Boolean).join(' · ')
                          : rows[n].label}
                        {here && ' · Current'}
                      </small>
                      <span dir="auto">{pattern ? excerpt(part.text, pattern) : rows[n].text}</span>
                    </span>
                    <ChevronRight />
                  </button>
                )
              })}
              {limit < count && (
                <button className="passage-more" onClick={() => setLimit(limit + batch)}>
                  Show {Math.min(batch, count - limit)} more
                </button>
              )}
            </div>
          </div>
        </dialog>
      )}
    </>
  )
}
