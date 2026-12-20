import { useState } from 'react'
import { ClipboardPaste, Share } from 'lucide-react'
import { Dialog, Busy, download } from './Common'
import { fromClipboard, filesToItems } from '../data/share'
import { message, type Imported } from '../data/store'

export function Receive({
  done,
  choose,
}: {
  done: (items: Imported[]) => Promise<void>
  choose: () => void
}) {
  const [help, setHelp] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  async function receive(text?: string, files?: File[]) {
    if (status) return
    setStatus('Receiving…')
    setError('')
    try {
      if (!files?.length && text === undefined) {
        try {
          text = await navigator.clipboard.readText()
        } catch {
          throw Error('Clipboard access unavailable. Touch and hold the field below, then choose Paste.')
        }
      }
      const items = files?.length
        ? await filesToItems(files, setStatus)
        : await fromClipboard(text || '', setStatus)
      await done(items)
      setHelp(false)
    } catch (e) {
      setError(message(e))
      setHelp(true)
    } finally {
      setStatus('')
    }
  }
  return (
    <>
      <div className="share-tools">
        <button className="soft-btn" disabled={!!status} onClick={() => receive()}>
          {status ? (
            <>
              <Busy />
              Receiving…
            </>
          ) : (
            <>
              <ClipboardPaste />
              Paste shared file
            </>
          )}
        </button>
        <button
          className="text-link"
          disabled={!!status}
          onClick={() => {
            setError('')
            setHelp(true)
          }}
        >
          <Share />
          Send to Doc Narrator
        </button>
      </div>
      {help && (
        <Dialog
          title="Send to Doc Narrator"
          close={() => {
            if (!status) setHelp(false)
          }}
        >
          <div className="stack share-guide">
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button
              className="primary"
              onClick={async () => {
                try {
                  const name = 'Send to Doc Narrator.shortcut'
                  const response = await fetch('/' + encodeURIComponent(name))
                  if (!response.ok) throw Error()
                  const installer = await response.blob()
                  if ((await installer.slice(0, 4).text()) !== 'AEA1') throw Error()
                  download(installer, name)
                } catch {
                  setError(
                    'Shortcut download unavailable. Reconnect to the app or use the manual steps below.',
                  )
                }
              }}
            >
              Install Share Sheet action
            </button>
            <p>
              Open the downloaded shortcut in Files and tap <strong>Add Shortcut</strong>. You only need
              to do this once.
            </p>
            <p>
              Choose <strong>Share → View More → Send to Doc Narrator</strong> in another app. Open Doc
              Narrator from your Home Screen, tap <strong>Paste shared file</strong> and allow paste.
            </p>
            <input
              aria-label="Paste shared file here"
              placeholder="Touch and hold here to paste"
              disabled={!!status}
              value=""
              onChange={() => {}}
              onPaste={(e) => {
                e.preventDefault()
                void receive(e.clipboardData.getData('text/plain'), Array.from(e.clipboardData.files))
              }}
            />
            {status && (
              <p role="status">
                <Busy /> {status}
              </p>
            )}
            <details>
              <summary>Build the shortcut manually</summary>
              <ol>
                <li>
                  In Shortcuts, tap + and name it <strong>Send to Doc Narrator</strong>.
                </li>
                <li>
                  In Details, turn on <strong>Show in Share Sheet</strong>. Accept Anything.
                </li>
                <li>
                  Add <strong>Make Archive</strong> with Shortcut Input. Choose ZIP.
                </li>
                <li>
                  Add <strong>Base64 Encode</strong> with the archive as input.
                </li>
                <li>
                  Add <strong>Copy to Clipboard</strong> with the encoded result. Turn on{' '}
                  <strong>Local Only</strong> and save.
                </li>
              </ol>
            </details>
            <p>
              This replaces your clipboard. Copy something else afterward to clear it. For files over 32
              MB or more than 100 files, use Share → Save to Files, then choose them here.
            </p>
            <button className="primary" disabled={!!status} onClick={choose}>
              Choose files instead
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
