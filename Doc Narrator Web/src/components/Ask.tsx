import { useEffect, useRef, useState } from 'react'
import { BookOpen, Send, Trash2, Download, Sparkles, Square, FileText, Search } from 'lucide-react'
import { Busy, Dialog, IconButton } from './Common'
import { retrieve } from '../intelligence/retrieve'
import { message, type RecordInfo, type Turn } from '../data/store'
import { player } from '../audio/player'

type Props = {
  doc: RecordInfo
  close: () => void
  installed: boolean
  models: () => void
  save: (chat: Turn[]) => void
  read: (turn: Turn) => void
}
export function Ask({ doc, close, installed, models, save, read }: Props) {
  const [mode, setMode] = useState(installed ? 'Chat' : 'Passages')
  const [q, setQ] = useState('')
  const [working, setWorking] = useState('')
  const [error, setError] = useState('')
  const [clear, setClear] = useState(false)
  const [sources, setSources] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const refs = retrieve(doc, q, 6)
  useEffect(
    () => () => {
      controller.current?.abort()
      if (installed) void import('../intelligence/assistant').then((m) => m.release())
    },
    [installed],
  )
  async function ask(summary: boolean) {
    if (working || (!summary && !q.trim())) return
    const cancel = new AbortController()
    controller.current = cancel
    setError('')
    setWorking('Starting local assistant…')
    try {
      const { respond } = await import('../intelligence/assistant')
      cancel.signal.throwIfAborted()
      const turn = await respond(doc, q, summary, cancel.signal, setWorking)
      save([...doc.chat, turn])
      setQ('')
    } catch (e) {
      if (!cancel.signal.aborted) setError(message(e))
    } finally {
      setWorking('')
      controller.current = null
    }
  }
  function jump(i: number) {
    player.jump(i, false)
    close()
  }
  return (
    <Dialog title="Ask document" close={close} wide>
      <div className="tabs">
        {(
          [
            ['Chat', Sparkles],
            ['Summary', FileText],
            ['Passages', Search],
          ] as const
        ).map(([name, Icon]) => (
          <button
            disabled={!!working}
            className={mode === name ? 'current' : ''}
            key={name}
            onClick={() => {
              setMode(name)
              setQ('')
              setError('')
            }}
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      <div className="stack">
        {mode === 'Passages' ? (
          <>
            <input placeholder="Find a topic" value={q} onChange={(e) => setQ(e.target.value)} />
            {refs.map((i) => (
              <button className="excerpt" onClick={() => jump(i)} key={i}>
                <small>Sentence {i + 1}</small>
                {doc.parts[i].text}
              </button>
            ))}
            {!refs.length && <p>No matching passages found.</p>}
          </>
        ) : (
          <>
            {!installed ? (
              <>
                <p>
                  Install Qwen once for offline chat and summaries. You can always search passages
                  without a model.
                </p>
                <button className="primary" onClick={models}>
                  <Download />
                  Get local assistant
                </button>
              </>
            ) : (
              <>
                <p>
                  Qwen runs on this device. Long documents use selected passages. Check answers against
                  the original.
                </p>
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault()
                    ask(mode === 'Summary')
                  }}
                >
                  <input
                    maxLength={350}
                    aria-label={mode === 'Chat' ? 'Question' : 'Focus topic'}
                    placeholder={mode === 'Chat' ? 'Ask about this document…' : 'Focus topic (optional)'}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    disabled={!!working}
                  />
                  {working ? (
                    <button
                      type="button"
                      className="soft-btn"
                      onClick={() => controller.current?.abort()}
                    >
                      <Square />
                      Stop
                    </button>
                  ) : (
                    <button className="primary" disabled={mode === 'Chat' && !q.trim()}>
                      {mode === 'Chat' ? (
                        <>
                          <Send />
                          Ask question
                        </>
                      ) : (
                        <>
                          <Sparkles />
                          Summarize
                        </>
                      )}
                    </button>
                  )}
                </form>
                {working && (
                  <p className="notice" role="status">
                    <Busy />
                    {working}
                  </p>
                )}
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
              </>
            )}
            {!!doc.chat.length && (
              <>
                <div className="line">
                  <strong>Saved on this device</strong>
                  {clear ? (
                    <button
                      className="danger"
                      onClick={() => {
                        save([])
                        setClear(false)
                      }}
                    >
                      Clear all answers
                    </button>
                  ) : (
                    <IconButton
                      label="Clear history"
                      disabled={!!working}
                      onClick={() => setClear(true)}
                    >
                      <Trash2 />
                    </IconButton>
                  )}
                </div>
                {doc.chat
                  .slice()
                  .reverse()
                  .map((t) => (
                    <section className="answer" key={t.date}>
                      <strong>{t.question}</strong>
                      <p>{t.answer}</p>
                      <div className="controls">
                        <button
                          className="text-link"
                          onClick={() => setSources(sources === t.date ? 0 : t.date)}
                        >
                          Source passages
                        </button>
                        <button className="text-link" disabled={!!working} onClick={() => read(t)}>
                          <BookOpen />
                          Open as reading
                        </button>
                      </div>
                      {sources === t.date &&
                        t.refs.map((i) => (
                          <button key={i} className="excerpt" onClick={() => jump(i)}>
                            {doc.parts[i].text}
                          </button>
                        ))}
                    </section>
                  ))}
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
