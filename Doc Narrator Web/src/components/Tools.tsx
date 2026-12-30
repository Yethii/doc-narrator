import { Send } from './Transfer'
import { Share } from 'lucide-react'
import { useState } from 'react'
import { Bookmark, Trash2, Download, Heart, Pen, FileAudio, BookOpen, RotateCcw } from 'lucide-react'
import { Dialog, download, Cover } from './Common'
import { fileSize, original, message, type RecordInfo } from '../data/store'
import { player } from '../audio/player'
export function Menu({
  doc,
  close,
  patch,
  remove,
  open,
  audio,
}: {
  doc: RecordInfo
  close: () => void
  patch: (data: Partial<RecordInfo>) => void
  remove: () => void
  open: () => void
  audio: () => void
}) {
  const [mode, setMode] = useState(''),
    [title, setTitle] = useState(doc.title),
    [error, setError] = useState('')
  async function exportFile() {
    try {
      const blob = await original(doc.id)
      const ext =
        doc.kind === 'PDF'
          ? '.pdf'
          : doc.kind === 'Article'
            ? '.html'
            : doc.kind === 'Markdown'
              ? '.md'
              : '.txt'
      download(
        blob || new Blob([doc.parts.map((p) => p.text).join('\n')], { type: 'text/plain' }),
        doc.sourceName || doc.title + ext,
      )
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <Dialog title="Document options" close={close}>
      <div className="doc-heading controls">
        <Cover doc={doc} />
        <strong>{doc.title}</strong>
      </div>
      <div className="file-info">
        {doc.sourceName && doc.sourceName !== doc.title && <strong>{doc.sourceName}</strong>}
        {doc.sourceBytes !== undefined && <div>Saved copy · {fileSize(doc.sourceBytes)}</div>}
        {!!doc.audioBytes && <div>Saved audio · {fileSize(doc.audioBytes)}</div>}
        {doc.kind === 'File' && (
          <div>
            {doc.epubUnreadable
              ? 'Saved as a copy. Try a smaller, unprotected EPUB with selectable text.'
              : doc.wordUnreadable
                ? 'Saved as a copy. Could not read this Word file. Try an unprotected .docx with selectable text or export a text PDF.'
                : 'Saved on this device. No readable text was found for narration.'}
          </div>
        )}
      </div>
      {!mode ? (
        <div className="actions">
          {doc.kind !== 'File' && (
            <>
              <button onClick={open}>
                <BookOpen />
                Open reader
              </button>
              <button onClick={audio}>
                <FileAudio />
                {doc.recordings?.length ? 'Audio options' : 'Prepare audio'}
              </button>
            </>
          )}
          <button
            onClick={() => {
              patch({ favorite: !doc.favorite })
              close()
            }}
          >
            <Heart />
            {doc.favorite ? 'Remove from favorites' : 'Add to favorites'}
          </button>
          <button onClick={() => setMode('rename')}>
            <Pen />
            Rename
          </button>
          {!doc.starter && !!doc.recordings?.length && (
            <button onClick={() => setMode('send')}>
              <Share />
              Share document and audio
            </button>
          )}
          <button onClick={exportFile}>
            <Download />
            {doc.starter ? 'Export text' : 'Save a copy'}
          </button>
          {doc.kind !== 'File' && (
            <button
              onClick={() => {
                if (player.get().id === doc.id) player.jump(0, false)
                patch({ pos: 0, finished: false, last: 0, offset: 0 })
                close()
              }}
            >
              <RotateCcw />
              Reset progress
            </button>
          )}
          <button className="danger" onClick={() => setMode('delete')}>
            <Trash2 />
            Delete document
          </button>
          {error && <p className="error">{error}</p>}
        </div>
      ) : mode === 'send' ? (
        <Send doc={doc} />
      ) : mode === 'rename' ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (title.trim()) {
              patch({ title: title.trim() })
              close()
            }
          }}
        >
          <input
            aria-label="Title"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <button className="primary" disabled={!title.trim()}>
            Save title
          </button>
        </form>
      ) : (
        <div className="stack">
          <p>
            Delete this copy from Doc Narrator? Any saved audio, bookmarks and conversations will also be
            removed. Files outside this app stay untouched.
          </p>
          <button className="danger fill" onClick={remove}>
            Confirm deletion
          </button>
          <button onClick={close}>Cancel</button>
        </div>
      )}
    </Dialog>
  )
}
export function MarkDialog({
  doc,
  close,
  patch,
  index,
}: {
  doc: RecordInfo
  close: () => void
  patch: (data: Partial<RecordInfo>) => Promise<boolean> | undefined
  index: number
}) {
  const existing = doc.marks.find((m) => m.index === index)
  const [text, setText] = useState(existing?.note || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const save = async (remove = false) => {
    setSaving(true)
    const marks = doc.marks.filter((m) => m.index !== index)
    if (!remove) marks.push({ index, note: text.trim() })
    if (await patch({ marks: marks.sort((a, b) => a.index - b.index) })) close()
    else {
      setSaving(false)
      setError(true)
    }
  }
  return (
    <Dialog title={existing ? 'Edit bookmark' : 'Bookmark sentence'} close={close}>
      <div className="stack">
        <blockquote>{doc.parts[index].text}</blockquote>
        <label>
          Note <small>(optional)</small>
          <textarea
            rows={4}
            placeholder="Add a thought…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {error && <p role="alert">Could not save this bookmark. Check your available storage.</p>}
        <button className="primary" disabled={saving} onClick={() => save()}>
          <Bookmark />
          Save bookmark
        </button>
        {existing && (
          <button className="danger" onClick={() => save(true)}>
            Remove bookmark
          </button>
        )}
      </div>
    </Dialog>
  )
}
export function TimerDialog({
  close,
  until,
  start,
}: {
  close: () => void
  until: number
  start: (n: number) => void
}) {
  return (
    <Dialog title="Sleep timer" close={close}>
      <div className="stack">
        {until ? (
          <p>
            Playback will pause around{' '}
            {new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
          </p>
        ) : (
          <p>Pause playback after a set time. Keep the app in the foreground for accurate timing.</p>
        )}
        <div className="choice-grid">
          {[5, 10, 15, 20, 30, 60].map((n) => (
            <button
              key={n}
              onClick={() => {
                start(n)
                close()
              }}
            >
              {n} min
            </button>
          ))}
        </div>
        {!!until && (
          <button
            className="soft-btn"
            onClick={() => {
              start(0)
              close()
            }}
          >
            Turn off timer
          </button>
        )}
      </div>
    </Dialog>
  )
}
