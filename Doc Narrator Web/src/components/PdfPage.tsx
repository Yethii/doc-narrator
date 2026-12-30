import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import { original, message, type RecordInfo } from '../data/store'
import { openPDF } from '../data/pdf'
import { Busy } from './Common'

type PDF = Awaited<ReturnType<typeof openPDF>>
type Props = {
  doc: RecordInfo
  target: { page: number; sentence?: number }
  positioned: { current: number }
  continuous: boolean
  onPage: (page: number) => void
  index: number
  jump: (i: number) => void
}
function Sheet({
  pdf,
  page,
  indices,
  doc,
  index,
  jump,
}: { pdf: PDF; page: number; indices: number[] } & Pick<Props, 'doc' | 'index' | 'jump'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState('')
  const gesture = useRef<{ x: number; y: number; dragged: boolean } | null>(null)
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    let stopped = false,
      cancel = () => {}
    const el = canvas.current!
    async function draw() {
      const source = await pdf.getPage(page)
      if (stopped) return
      const base = source.getViewport({ scale: 1 })
      const width = Math.min(
        1700,
        Math.ceil(el.parentElement!.clientWidth * Math.max(1.5, devicePixelRatio)),
      )
      const viewport = source.getViewport({ scale: Math.min(width / base.width, 2200 / base.height) })
      el.width = Math.ceil(viewport.width)
      el.height = Math.ceil(viewport.height)
      const task = source.render({ canvas: el, viewport })
      cancel = () => task.cancel()
      await task.promise
      if (!stopped) {
        el.parentElement!.style.aspectRatio = String(base.width / base.height)
        setPainted(true)
      }
      source.cleanup()
    }
    draw().catch((e) => {
      if (!stopped) setError(message(e))
    })
    return () => {
      stopped = true
      cancel()
      el.width = el.height = 0
    }
  }, [pdf, page])
  return (
    <>
      {!painted && !error && <Busy />}
      {error && <p className="error">{error}</p>}
      <canvas ref={canvas} style={{ visibility: painted ? 'visible' : 'hidden' }} />
      {painted &&
        indices.map((i) =>
          doc.parts[i].bounds?.map(([x, y, w, h], j) => (
            <button
              key={i + '-' + j}
              title={doc.parts[i].text}
              aria-label={'Read sentence ' + (i + 1)}
              tabIndex={i === index && j === 0 ? 0 : -1}
              className={'pdf-hit ' + (i === index ? 'on' : '')}
              onPointerDown={(e) => {
                gesture.current = { x: e.clientX, y: e.clientY, dragged: false }
              }}
              onPointerMove={(e) => {
                const start = gesture.current
                if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8)
                  start.dragged = true
              }}
              onPointerCancel={() => {
                if (gesture.current) gesture.current.dragged = true
              }}
              onClick={(e) => {
                if (!e.detail || !gesture.current?.dragged) jump(i)
                gesture.current = null
              }}
              style={{
                left: x * 100 + '%',
                top: y * 100 + '%',
                width: w * 100 + '%',
                height: h * 100 + '%',
              }}
            />
          )),
        )}
    </>
  )
}

export default function PdfPage({ doc, target, positioned, continuous, onPage, index, jump }: Props) {
  const [pdf, setPdf] = useState<PDF>()
  const [error, setError] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(() => new Set([target.page]))
  const count = doc.pageCount || 1
  const parts = useMemo(() => {
    const groups = Array.from({ length: count }, () => [] as number[])
    doc.parts.forEach((s, i) => groups[(s.page || 1) - 1]?.push(i))
    return groups
  }, [doc.parts, count])
  useEffect(() => {
    let stopped = false,
      instance: PDF | undefined
    async function read() {
      const blob = await original(doc.id)
      if (!blob) throw Error('The original file is unavailable. Open reading view instead.')
      instance = await openPDF(blob)
      if (stopped) await instance.loadingTask.destroy()
      else setPdf(instance)
    }
    read().catch((e) => {
      if (!stopped) setError(message(e))
    })
    return () => {
      stopped = true
      void instance?.loadingTask.destroy()
    }
  }, [doc.id])

  // Keep placeholders for every page but only rasterize the visible neighborhood.
  useLayoutEffect(() => {
    if (!continuous || !root.current) return
    const list = root.current,
      pane = list.parentElement!
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible((prev) => {
          const next = new Set(prev)
          for (const e of entries) {
            const n = Number((e.target as HTMLElement).dataset.pdfPage)
            if (e.isIntersecting) next.add(n)
            else next.delete(n)
          }
          return next
        })
      },
      { root: pane, rootMargin: '360px 0px' },
    )
    for (const el of list.children) observer.observe(el)
    function update() {
      const anchor = pane.getBoundingClientRect().top + pane.clientHeight * 0.35
      let l = 0,
        r = count - 1
      while (l < r) {
        const m = Math.floor((l + r) / 2)
        if (list.children[m].getBoundingClientRect().bottom < anchor) l = m + 1
        else r = m
      }
      onPage(
        pane.scrollTop > 0 && pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 1
          ? count
          : l + 1,
      )
    }
    pane.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      pane.removeEventListener('scroll', update)
    }
  }, [continuous, count, onPage])
  useLayoutEffect(() => {
    const list = root.current
    if (!list) return
    const pane = list.parentElement!
    const sheet = list.children[continuous ? target.page - 1 : 0]
    if (!sheet) return
    const box = sheet.getBoundingClientRect(),
      viewport = pane.getBoundingClientRect()
    const bounds = target.sentence !== undefined ? doc.parts[target.sentence]?.bounds?.[0] : undefined
    if (bounds) {
      const y = box.top - viewport.top + bounds[1] * box.height
      if (y < 0 || y + bounds[3] * box.height > pane.clientHeight)
        pane.scrollTop += y - pane.clientHeight * 0.3
    } else pane.scrollTop += box.top - viewport.top - 8
    positioned.current = pane.scrollTop
    onPage(target.page)
  }, [target, continuous, onPage, doc.parts, positioned])
  if (error) return <p className="error">{error}</p>
  const pages = continuous ? parts.map((_, i) => i + 1) : [target.page]
  return (
    <div ref={root} className="pdf-stack">
      {pages.map((page) => (
        <div
          key={page}
          className="pdf-stage"
          data-pdf-page={page}
          style={{ aspectRatio: String(doc.pageRatios?.[page - 1] || 0.75) }}
        >
          {pdf && (!continuous || visible.has(page)) ? (
            <Sheet {...{ pdf, page, doc, index, jump }} indices={parts[page - 1]} />
          ) : (
            <Busy />
          )}
        </div>
      ))}
    </div>
  )
}
