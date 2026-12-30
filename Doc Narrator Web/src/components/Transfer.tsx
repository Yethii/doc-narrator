import { useState } from 'react'
import { Share, Download } from 'lucide-react'
import { Dialog, download } from './Common'
import { clock, fileSize, message, type RecordInfo, type Recording } from '../data/store'
import { makeTransfer, type Incoming, type Match } from '../data/transfer'
import { voiceName } from '../audio/voice'

const label = (r: Recording) =>
  [
    voiceName(r.voice),
    clock(r.duration),
    fileSize(r.bytes),
    r.created ? new Date(r.created).toLocaleString() : r.origin,
  ].join(' · ')

export function Send({ doc }: { doc: RecordInfo }) {
  const tracks = doc.recordings!
  const [selected, select] = useState(doc.activeRecording || tracks[0].id)
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const canShare = file && navigator.canShare?.({ files: [file] })
  return (
    <div className="stack">
      <p>
        Choose a recording. The ZIP includes the original document, bookmarks and reading position. Only
        share it with someone you trust.
      </p>
      <select
        className="native-voice"
        aria-label="Recording to share"
        disabled={!!busy}
        value={selected}
        onChange={(e) => {
          select(e.target.value)
          setFile(undefined)
          setError('')
        }}
      >
        {tracks.map((t) => (
          <option key={t.id} value={t.id}>
            {label(t)}
          </option>
        ))}
      </select>
      {!file ? (
        <button
          className="primary fill"
          disabled={!!busy}
          onClick={async () => {
            setError('')
            setBusy('Preparing transfer…')
            try {
              setFile(
                await makeTransfer(
                  doc,
                  tracks.find((r) => r.id === selected)!,
                  setBusy,
                ),
              )
            } catch (e) {
              setError(message(e))
            } finally {
              setBusy('')
            }
          }}
        >
          {busy || 'Prepare transfer'}
        </button>
      ) : (
        <>
          <strong>{fileSize(file.size)} · Ready to send</strong>
          {canShare && (
            <button
              className="primary fill"
              onClick={async () => {
                try {
                  await navigator.share({ files: [file] })
                } catch (e) {
                  if (!(e instanceof DOMException && e.name === 'AbortError'))
                    setError('Save the ZIP and share it from Files.')
                }
              }}
            >
              <Share />
              Share via AirDrop
            </button>
          )}
          <button className="soft-btn" onClick={() => download(file, file.name)}>
            <Download />
            Save transfer ZIP
          </button>
          <p>
            {!canShare && 'Save the ZIP, then choose Share → AirDrop in Files. '}On the receiving device,
            save the ZIP to Files. In Doc Narrator choose Add document → Choose files. Select the ZIP
            without unzipping it.
          </p>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export function Review({
  input,
  found,
  close,
  save,
}: {
  input: Incoming
  found: Match[]
  close: () => void
  save: (match: Match | undefined, replace: boolean, choice: string) => Promise<void>
}) {
  const exact = found.filter((f) => f.same)
  const choices = exact.length ? exact : found
  const [id, setId] = useState(exact[0]?.doc.id || '')
  const match = choices.find((f) => f.doc.id === id)
  const [replace, setReplace] = useState(false)
  const [choice, choose] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const old = match?.doc
  const identical = match?.identical || []
  const audio = choice || (identical.length ? 'reuse' : 'add')
  const changing =
    !!old && (!match?.compatible || replace || old.recordings?.some((r) => r.id === audio))
  const selected = old?.recordings?.find((r) => r.id === audio)
  return (
    <Dialog
      title="Review transfer"
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="stack">
        <strong>{input.doc.title}</strong>
        <p>
          {input.doc.kind} · {fileSize(input.source.size)} · {input.doc.marks.length} bookmarks ·
          Sentence {input.doc.pos + 1}
        </p>
        <p>
          {voiceName(input.voice)} · {clock(input.duration)} · {fileSize(input.audio.size)}
        </p>
        {!!choices.length && (
          <>
            <strong>
              {exact.length ? 'Document already on this device' : 'Same name, different file'}
            </strong>
            <select
              className="native-voice"
              aria-label="Destination document"
              disabled={busy}
              value={id}
              onChange={(e) => {
                setId(e.target.value)
                setReplace(false)
                choose('')
                setConfirm(false)
              }}
            >
              {!exact.length && <option value="">Import as a different document</option>}
              {choices.map(({ doc }, i) => (
                <option key={doc.id} value={doc.id}>
                  {i + 1}. {doc.title} · {fileSize(doc.sourceBytes || 0)} · {doc.recordings?.length || 0}{' '}
                  recordings
                </option>
              ))}
            </select>
          </>
        )}
        {old && match?.compatible && (
          <>
            <select
              className="native-voice"
              aria-label="Document conflict"
              disabled={busy}
              value={replace ? 'replace' : 'keep'}
              onChange={(e) => {
                setReplace(e.target.value === 'replace')
                setConfirm(false)
              }}
            >
              <option value="keep">Keep local document, position and bookmarks</option>
              <option value="replace">Replace document, position and bookmarks</option>
            </select>
            {identical.length > 0 && <p>Identical audio already saved. Only one copy is needed.</p>}
            <select
              className="native-voice"
              aria-label="Recording conflict"
              disabled={busy}
              value={audio}
              onChange={(e) => {
                choose(e.target.value)
                setConfirm(false)
              }}
            >
              {identical.length ? (
                <option value="reuse">Use identical saved recording</option>
              ) : (
                <option value="add">Add this recording</option>
              )}
              <option value="skip">Keep local audio only</option>
              {old.recordings
                ?.filter((t) => !identical.length || identical.includes(t.id))
                .map((t, i) => (
                  <option key={t.id} value={t.id}>
                    Replace {i + 1}. {label(t)}
                  </option>
                ))}
            </select>
          </>
        )}
        {old && !match?.compatible && (
          <p className="error">
            Replacing “{old.title}” removes its saved document, all {old.recordings?.length || 0}{' '}
            recordings, bookmarks and conversations. The contents or sentence timings differ.
          </p>
        )}
        {selected && <p>Delete and replace {label(selected)}. Other recordings stay saved.</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          className="primary fill"
          disabled={busy}
          onClick={async () => {
            if (changing && !confirm) {
              setConfirm(true)
              return
            }
            setBusy(true)
            try {
              await save(match, !match?.compatible || replace, audio)
            } catch (e) {
              setError(message(e))
              setBusy(false)
            }
          }}
        >
          {busy
            ? 'Saving…'
            : changing
              ? confirm
                ? 'Confirm replacement'
                : 'Review replacement'
              : old
                ? 'Apply and open'
                : 'Import and open'}
        </button>
        <button className="soft-btn" disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}
