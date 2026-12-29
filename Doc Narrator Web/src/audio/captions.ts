import type { RecordInfo, Track } from '../data/store'
import { recordingLines } from './paper'

export type Format = 'vtt' | 'srt' | 'txt'

function time(ms: number, separator: string) {
  const pair = (value: number) => String(Math.floor(value)).padStart(2, '0')
  return (
    [pair(ms / 3600000), pair((ms / 60000) % 60), pair((ms / 1000) % 60)].join(':') +
    separator +
    String(ms % 1000).padStart(3, '0')
  )
}

export function transcript(
  doc: RecordInfo,
  track: Pick<Track, 'starts' | 'duration'>,
  paper: boolean,
  format: Format,
) {
  const lines = recordingLines(doc, paper)
  const times = [...track.starts, track.duration].map((t) => Math.round(t * 1000))
  if (
    times.length !== lines.length + 1 ||
    times.some((t, i) => !Number.isSafeInteger(t) || t < 0 || (i > 0 && t < times[i - 1]))
  )
    throw Error('This recording does not have matching sentence timings.')
  const cues: string[] = []
  const stamp = (t: number) => time(t, format === 'srt' ? ',' : '.')
  for (const [i, line] of lines.entries()) {
    const start = times[i],
      end = times[i + 1]
    const text = line.replace(/\s+/g, ' ').trim()
    if (start === end || !text) continue
    if (format === 'txt') {
      cues.push('[' + stamp(start) + '] ' + text)
      continue
    }
    const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    cues.push([String(cues.length + 1), stamp(start) + ' --> ' + stamp(end), safe].join('\n'))
  }
  if (!cues.length) throw Error('No timed sentences found.')
  return new Blob(
    [format === 'vtt' ? 'WEBVTT\n\n' : '', cues.join(format === 'txt' ? '\n' : '\n\n'), '\n\n'],
    { type: (format === 'vtt' ? 'text/vtt' : 'text/plain') + ';charset=utf-8' },
  )
}
