import type { RecordInfo } from '../data/store'

export function isPaper(doc: RecordInfo) {
  return (
    doc.kind === 'PDF' && doc.parts.slice(0, 60).some((s) => /^(abstract\b|arxiv:\s*\d)/i.test(s.text))
  )
}

// Preserve one cue per original segment. Empty cues consume no audio time, so
// the current sentence still maps to the printed page and its highlight boxes.
export function recordingLines(doc: RecordInfo, paper: boolean) {
  const lines = doc.parts.map((s) => s.text)
  if (!paper) return lines
  let refs = false
  const result = lines.map((raw, i) => {
    if (/^(?:\d+\.?\s+)?(?:references|bibliography)$/i.test(raw) && i > lines.length * 0.25) refs = true
    if (refs && /^(appendix|supplementary material)\b/i.test(raw)) refs = false
    if (refs || /^arxiv:\s*\d/i.test(raw) || /[\w.]+@[\w.-]+\.[a-z]{2,}/i.test(raw)) return ''
    let text = raw
      .replace(/\[\d+(?:\s*[,–-]\s*\d+)*\](?:\s*[–-]\s*\[\d+\])*/g, '')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim()
    if (i === 1 && /[a-z]\d+,/.test(text)) text = text.replace(/([a-z])\d+(?=,|$)/g, '$1')
    text = text.replace(/^([A-Z]) ([A-Z])([a-z]{3,})\b/, (_, a, b, c) => a + b.toLowerCase() + c)
    if (/^(?:[A-Z]|[IVX]+)\.$/.test(text)) return ''
    if (/^(?:[A-Z ]{5,})$/.test(text)) return text[0] + text.slice(1).toLowerCase() + '.'
    if (/^(?:Figure|Fig\.|Table)\s+[\dIVX]+[.:]/i.test(text)) return text
    const words = text.match(/\p{L}{3,}/gu)?.length || 0
    const digits = text.match(/\d/g)?.length || 0
    const math = text.match(/[=∈∑⊤∥∞√∫∂≤≥∇∼≈±↑↓×∏∝∧]/g)?.length || 0
    // Dense numeric rows and isolated equation fragments are usually unreadable aloud.
    if ((digits > 6 && digits > words * 2) || (math && words < 4) || (!words && text.length < 35))
      return ''
    if (text.length < 75 && !/[.!?]$/.test(text)) {
      // Short labels in an illustration immediately above its caption.
      for (
        let j = i + 1;
        j < Math.min(i + 45, lines.length) && doc.parts[j].page === doc.parts[i].page;
        j++
      ) {
        if (/^(?:Figure|Fig\.)\s+\d+[:.]/.test(lines[j])) return ''
        if (lines[j].length > 90) break
      }
    }
    if (words <= 2 && /(?:\bVar\.|\bRMSE\b|\bMPPI\b|[()=]|^.{1,2}\s)/.test(text)) return ''
    return text.replace(/^\(\d+\)\s+/, '').replace(/[\u0000-\u001f]/g, ' ')
  })
  return result.some(Boolean) ? result : lines
}
