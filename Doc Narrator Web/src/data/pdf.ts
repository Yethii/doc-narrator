import { getDocument, GlobalWorkerOptions, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { makeDoc, splitText } from './parse'
import type { Segment } from './store'
GlobalWorkerOptions.workerSrc = workerUrl

export async function openPDF(blob: Blob) {
  const base = location.origin + '/pdf/'
  return getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    cMapPacked: true,
    cMapUrl: base + 'cmaps/',
    standardFontDataUrl: base + 'standard_fonts/',
    wasmUrl: base + 'wasm/',
    iccUrl: base + 'iccs/',
    useWorkerFetch: true,
    isOffscreenCanvasSupported: false,
  }).promise
}
type Fragment = { text: string; x: number; y: number; w: number; h: number }
type Line = { runs: Fragment[]; label: string }
export async function parsePDF(blob: Blob, title: string, update?: (s: string) => void) {
  const pdf = await openPDF(blob)
  const pages: Line[][] = []
  const pageRatios: number[] = []
  const repeat = new Map<string, number>()
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      update?.('Reading page ' + n + ' of ' + pdf.numPages)
      const page = await pdf.getPage(n)
      const view = page.getViewport({ scale: 1 })
      pageRatios.push(view.width / view.height)
      const { items } = await page.getTextContent()
      const lines: Line[] = []
      let runs: Fragment[] = []
      function flush() {
        if (runs.length)
          lines.push({
            runs,
            label: runs
              .map((f) => f.text)
              .join(' ')
              .trim(),
          })
        runs = []
      }
      for (const item of items) {
        if (!('str' in item)) continue
        if (item.str.trim()) {
          const t = Util.transform(view.transform, item.transform)
          const height = Math.hypot(t[2], t[3]) || item.height || 10
          const w = item.width / view.width,
            h = height / view.height
          const x = t[4] / view.width,
            y = t[5] / view.height - h * 0.86
          const last = runs.at(-1)
          if (last && (Math.abs(last.y - y) > h * 0.7 || x - last.x - last.w > h * 3)) flush()
          runs.push({ text: item.str, x, y, w, h })
        }
        if (item.hasEOL) flush()
      }
      flush()
      for (const label of new Set([...lines.slice(0, 2), ...lines.slice(-2)].map((l) => l.label))) {
        repeat.set(label, 1 + (repeat.get(label) || 0))
      }
      pages.push(lines)
      page.cleanup()
    }
    const parts: Segment[] = []
    pages.forEach((lines, i) => {
      let text = ''
      let spans: (Fragment & { start: number; end: number })[] = []
      function finish() {
        const block = parts.length
        let cursor = 0
        for (const s of splitText(text)) {
          const end = s.index + s.text.length
          while (cursor < spans.length && spans[cursor].end <= s.index) cursor++
          const bounds: number[][] = []
          for (let j = cursor; j < spans.length && spans[j].start < end; j++) {
            const r = spans[j]
            const from = Math.max(0, s.index - r.start) / r.text.length
            const to = Math.min(1, (end - r.start) / r.text.length)
            bounds.push([r.x + from * r.w, r.y, (to - from) * r.w, r.h * 1.12])
          }
          parts.push({ text: s.text, block, bounds, page: i + 1 })
        }
        text = ''
        spans = []
      }
      for (const [lineNo, line] of lines.entries()) {
        const margin = lineNo < 2 || lineNo >= lines.length - 2
        if (
          margin &&
          lines.length > 4 &&
          ((line.label.length < 125 &&
            (repeat.get(line.label) || 0) >= Math.max(3, pages.length * 0.45)) ||
            /^\d{1,5}$/.test(line.label))
        )
          continue
        const first = line.runs[0],
          prev = spans.at(-1)
        if (
          prev &&
          (first.y - prev.y > 1.7 * prev.h ||
            first.y < prev.y - prev.h * 0.5 ||
            Math.abs(first.h - prev.h) > prev.h * 0.22)
        )
          finish()
        for (const run of line.runs) {
          const last = spans.at(-1)
          if (
            text &&
            !/\s$/.test(text) &&
            !/^\s/.test(run.text) &&
            (run === first || !last || run.x - last.x - last.w > run.h * 0.13)
          ) {
            if (run === first && /\p{L}-$/u.test(text) && /^\p{Ll}/u.test(run.text)) {
              text = text.slice(0, -1)
              if (last) last.end--
            } else text += ' '
          }
          spans.push({ ...run, start: text.length, end: text.length + run.text.length })
          text += run.text
        }
      }
      finish()
    })
    if (
      /^\d{4}\.\d{4,5}(v\d+)?$/i.test(title) &&
      parts[0]?.text.length > 15 &&
      parts[0].text.length < 200
    )
      title = parts[0].text
    return makeDoc(title, 'PDF', parts, { pageCount: pdf.numPages, pageRatios })
  } finally {
    await pdf.loadingTask.destroy()
  }
}
