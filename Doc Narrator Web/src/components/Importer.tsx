import { useRef, useState } from 'react'
import { FileUp, ClipboardPenLine, Link, ShieldCheck, UploadCloud } from 'lucide-react'
import { Dialog, Busy } from './Common'
import { filesToItems } from '../data/share'
import { importURL, makeDoc, parseText } from '../data/parse'
import { message, type Imported } from '../data/store'
export function Importer({
  close,
  done,
}: {
  close: () => void
  done: (items: Imported[]) => Promise<void>
}) {
  const [tab, setTab] = useState('File')
  const [text, setText] = useState(''),
    [title, setTitle] = useState(''),
    [url, setURL] = useState('')
  const [status, setStatus] = useState(''),
    [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  async function submit(files?: FileList) {
    if (status) return
    setError('')
    setStatus('Adding document…')
    try {
      if (tab === 'File') {
        if (!files?.length) return
        await done(await filesToItems(files, setStatus))
      } else if (tab === 'Paste text')
        await done([
          {
            doc: makeDoc(title, 'Markdown', parseText(text, true)),
            source: new Blob([text], { type: 'text/markdown' }),
          },
        ])
      else await done([await importURL(url)])
    } catch (e) {
      setError(message(e))
    } finally {
      setStatus('')
      if (field.current) field.current.value = ''
    }
  }
  return (
    <Dialog
      title="Add document"
      close={() => {
        if (!status) close()
      }}
    >
      <div className="tabs">
        {(
          [
            ['File', FileUp],
            ['Paste text', ClipboardPenLine],
            ['Web link', Link],
          ] as const
        ).map(([name, Icon]) => (
          <button
            key={name}
            className={tab === name ? 'current' : ''}
            disabled={!!status}
            onClick={() => {
              setTab(name)
              setError('')
            }}
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {tab === 'File' ? (
        <>
          <input
            type="file"
            hidden
            ref={field}
            aria-label="Select files"
            multiple
            onChange={(e) => submit(e.target.files!)}
          />
          <button
            className={'dropzone ' + (drag ? 'drag' : '')}
            onClick={() => field.current?.click()}
            disabled={!!status}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              submit(e.dataTransfer.files)
            }}
          >
            <UploadCloud />
            <strong>Choose files or drop them here</strong>
            <span>
              Read PDFs, EPUB, Word (.docx), text, Markdown and HTML. Keep a copy of any other file.
            </span>
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          {tab === 'Paste text' ? (
            <>
              <label>
                Title <small>(optional)</small>
                <input
                  placeholder="Untitled document"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                Text or Markdown
                <textarea
                  rows={8}
                  required
                  placeholder="Paste your text here…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                Article address
                <input
                  required
                  inputMode="url"
                  value={url}
                  placeholder="https://…"
                  onChange={(e) => setURL(e.target.value)}
                />
              </label>
              <p>
                Importing a new link contacts that site once. If it blocks direct access, paste the text
                or open a saved copy. Imported articles stay available offline.
              </p>
            </>
          )}
          <button
            className="primary"
            disabled={!!status || !(tab === 'Paste text' ? text.trim() : url.trim())}
          >
            Add to library
          </button>
        </form>
      )}
      {status && (
        <p role="status" className="notice">
          <Busy />
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <p className="notice">
        <ShieldCheck />
        Documents are stored on this device.
      </p>
    </Dialog>
  )
}
