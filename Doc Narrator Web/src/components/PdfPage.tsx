import { useEffect, useState, useRef } from 'react'
import { original, message, type RecordInfo } from '../data/store'
import { openPDF } from '../data/pdf'
import { Busy } from './Common'

type PDF = Awaited<ReturnType<typeof openPDF>>
export default function PdfPage({
  doc,
  page,
  index,
  jump,
}: {
  doc: RecordInfo
  page: number
  index: number
  jump: (i: number) => void
}) {
  const [pdf, setPdf] = useState<PDF>()
  const [error, setError] = useState('')
  const [rendered, setRendered] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let stopped = false,
      instance: PDF | undefined
    async function read() {
      const blob = await original(doc.id)
      if (!blob) throw Error('The original file is unavailable. Switch to Reading view.')
      instance = await openPDF(blob)
      if (stopped) await instance.loadingTask.destroy()
      else setPdf(instance)
    }
    read().catch((e) => {
      if (!stopped) setError(message(e))
    })
    return () => {
      stopped = true
      instance?.loadingTask.destroy()
    }
  }, [doc.id])
  useEffect(() => {
    if (!pdf) return
    let canceled = false,
      cancel: () => void = () => {}
    setRendered(0)
    async function paint(p: PDF) {
      const source = await p.getPage(page)
      if (canceled) return
      const canvasEl = canvas.current!
      const v = source.getViewport({ scale: 1 })
      const viewport = source.getViewport({ scale: Math.min(1840 / v.width, 2420 / v.height) })
      canvasEl.width = Math.ceil(viewport.width)
      canvasEl.height = Math.ceil(viewport.height)
      const render = source.render({ canvas: canvasEl, viewport })
      cancel = () => render.cancel()
      await render.promise
      if (!canceled) {
        setRendered(page)
        canvasEl.closest('.pages')?.scrollTo(0, 0)
      }
    }
    paint(pdf).catch((e) => {
      if (!canceled) setError(message(e))
    })
    return () => {
      canceled = true
      cancel()
    }
  }, [pdf, page])
  useEffect(() => {
    const rect = wrap.current?.querySelector('.on')?.getBoundingClientRect(),
      container = wrap.current?.closest('.pages')
    if (!rect || !container) return
    const bounds = container.getBoundingClientRect()
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      container.scrollTop += rect.top - bounds.top - bounds.height * 0.3
  }, [index, rendered])
  if (error) return <p className="error">{error}</p>
  return (
    <div className="pdf-stage" ref={wrap}>
      {rendered !== page && <Busy />}
      <canvas ref={canvas} style={{ visibility: rendered === page ? 'visible' : 'hidden' }} />
      {rendered === page &&
        doc.parts.map(
          (s, i) =>
            s.page === page &&
            s.bounds?.map(([x, y, w, h], j) => (
              <button
                key={i + '-' + j}
                title={s.text}
                aria-label={'Read sentence ' + (i + 1)}
                tabIndex={i === index && j === 0 ? 0 : -1}
                className={'pdf-hit ' + (i === index ? 'on' : '')}
                onClick={() => jump(i)}
                style={{
                  left: x * 100 + '%',
                  top: y * 100 + '%',
                  width: w * 100 + '%',
                  height: h * 100 + '%',
                }}
              />
            )),
        )}
    </div>
  )
}
