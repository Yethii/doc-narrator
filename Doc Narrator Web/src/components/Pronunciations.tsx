import { useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Square, Trash2, Volume2 } from 'lucide-react'
import {
  clean,
  dictionaryKey,
  maxEntries,
  maxTerm,
  maxSpoken,
  pronunciationFor,
  readDictionary,
  type Pronunciation,
} from '../audio/pronunciation'
import { player } from '../audio/player'
import { selectedSpeaker, synth, voiceName } from '../audio/voice'
import { message, type RecordInfo } from '../data/store'
import { Dialog, IconButton } from './Common'

function Listen({ text }: { text: string }) {
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])

  async function preview() {
    if (current.current) {
      current.current.abort()
      return
    }
    const controller = new AbortController()
    current.current = controller
    const { signal } = controller
    const stop = () => controller.abort()
    signal.addEventListener('abort', () => {
      current.current = null
      setPlaying(false)
    })
    setPlaying(true)
    setError('')
    if (player.get().status !== 'paused') player.pause()
    try {
      if (player.voice === 'system') {
        const voice = selectedSpeaker()
        if (!voice) throw Error('Install an offline voice to listen to the preview.')
        const line = new SpeechSynthesisUtterance(text)
        line.voice = voice
        line.lang = voice.lang
        line.onend = stop
        line.onerror = () => {
          if (!signal.aborted) setError('The device voice could not play this preview.')
          stop()
        }
        signal.addEventListener('abort', () => speechSynthesis.cancel())
        speechSynthesis.speak(line)
      } else {
        const track = await synth.sentence(player.voice, text, signal, true)
        if (signal.aborted) return
        const url = URL.createObjectURL(track.blob)
        const audio = new Audio(url)
        audio.onended = stop
        audio.onerror = () => {
          if (!signal.aborted) setError('Could not play this preview.')
          stop()
        }
        signal.addEventListener('abort', () => {
          audio.pause()
          URL.revokeObjectURL(url)
        })
        await audio.play()
      }
    } catch (e) {
      if (!signal.aborted) setError(message(e))
      stop()
    }
  }

  return (
    <>
      <button type="button" className="quiet" onClick={preview}>
        {playing ? <Square /> : <Volume2 />}
        {playing ? 'Stop preview' : 'Listen · ' + voiceName(player.voice)}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export function Pronunciations({ doc, close }: { doc?: RecordInfo; close: () => void }) {
  const [entries, setEntries] = useState(readDictionary)
  const [editing, setEditing] = useState('')
  const [remove, setRemove] = useState('')
  const [term, setTerm] = useState('')
  const [spoken, setSpoken] = useState('')
  const [sample, setSample] = useState<string>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const target = clean(term),
    replacement = clean(spoken)
  const other = entries.filter((entry) => entry.term !== editing)
  const duplicate = other.some((entry) => entry.term === target)
  const valid = target && replacement && !duplicate && other.length < maxEntries
  const next = valid ? [{ term: target, spoken: replacement }, ...other] : entries
  const example = useMemo(() => {
    if (!target || !doc) return target
    const match = pronunciationFor([{ term: target, spoken: '' }])
    return doc.parts.find(({ text }) => match(text) !== text.normalize('NFC'))?.text || target
  }, [target, doc?.parts])
  const original = sample ?? example
  const preview = pronunciationFor(next)(original)

  function edit(entry?: Pronunciation) {
    setEditing(entry?.term || '')
    setTerm(entry?.term || '')
    setSpoken(entry?.spoken || '')
    setSample(undefined)
    setError('')
    setNotice('')
    setRemove('')
    if (entry) {
      input.current?.focus()
      input.current?.scrollIntoView({ block: 'center' })
    }
  }
  function save(items: Pronunciation[], notice: string) {
    if (JSON.stringify(readDictionary()) !== JSON.stringify(entries)) {
      setEntries(readDictionary())
      edit()
      setError('The dictionary changed in another window. Please try again.')
      return
    }
    try {
      localStorage.setItem(dictionaryKey, JSON.stringify(items))
    } catch {
      setError('Could not save the dictionary. Check browser storage and try again.')
      return
    }
    setEntries(items)
    player.refreshPronunciations()
    edit()
    setNotice(notice)
  }
  return (
    <Dialog title="Pronunciations" close={close}>
      <div className="dictionary stack">
        <p>
          Use these terms across all documents in this browser. Changes pause live speech and apply to
          new recordings. Saved audio stays the same.
        </p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) save(next, 'Saved pronunciation for ' + target + '.')
          }}
        >
          <label>
            Written term
            <input
              ref={input}
              value={term}
              maxLength={maxTerm}
              placeholder="Siobhán, MRI, or CRISPR"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => {
                setTerm(e.target.value)
                setNotice('')
              }}
            />
          </label>
          <small>Match whole words or phrases, including capitalization.</small>
          <label>
            Say as
            <input
              value={spoken}
              maxLength={maxSpoken}
              placeholder="Shiv awn, M R I, or crisper"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setSpoken(e.target.value)}
            />
          </label>
          {duplicate && (
            <p role="alert" className="error">
              Already saved. Edit the entry below.
            </p>
          )}
          {other.length >= maxEntries && <p role="alert">Remove a term before adding another.</p>}
          {(original || sample !== undefined) && (
            <div className="dictionary-preview stack">
              <label>
                Preview text
                <textarea
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  rows={2}
                  maxLength={600}
                  value={original}
                  onChange={(e) => setSample(e.target.value)}
                />
              </label>
              <div>
                <small>Spoken preview</small>
                <output aria-label="Spoken preview">{preview}</output>
              </div>
              {preview.trim() && <Listen key={preview} text={preview} />}
            </div>
          )}
          <div className="line">
            {editing && (
              <button className="quiet" type="button" onClick={() => edit()}>
                Cancel edit
              </button>
            )}
            <button className="primary grow" disabled={!valid}>
              {editing ? 'Save changes' : 'Add pronunciation'}
            </button>
          </div>
        </form>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {entries.length > 0 && (
          <section aria-label="Saved pronunciations">
            <h3>Saved terms · {entries.length}</h3>
            {entries.map((entry) => (
              <div className="dictionary-entry" key={entry.term}>
                <div className="line">
                  <div className="grow">
                    <strong>{entry.term}</strong>
                    <small>{entry.spoken}</small>
                  </div>
                  <IconButton label={'Edit ' + entry.term} onClick={() => edit(entry)}>
                    <Pencil />
                  </IconButton>
                  <IconButton label={'Delete ' + entry.term} onClick={() => setRemove(entry.term)}>
                    <Trash2 />
                  </IconButton>
                </div>
                {remove === entry.term && (
                  <div className="line">
                    <button className="quiet" onClick={() => setRemove('')}>
                      Cancel
                    </button>
                    <button
                      className="danger"
                      onClick={() =>
                        save(
                          entries.filter((e) => e !== entry),
                          'Pronunciation deleted.',
                        )
                      }
                    >
                      Confirm deletion
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>
        )}
      </div>
    </Dialog>
  )
}
