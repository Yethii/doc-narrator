import { useEffect, useRef, type ReactNode } from 'react'
import { X, ChevronDown, LoaderCircle } from 'lucide-react'
import type { RecordInfo } from '../data/store'

export function Brand() {
  return (
    <span className="brand">
      <svg aria-hidden="true" viewBox="0 0 40 40" width="38" height="38">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="3.6"
          strokeLinecap="round"
          d="M3 17v6m6-13v20m6-26v32m6-23v14m6-18v22m6-19v16m6-11v6"
        />
        <circle fill="currentColor" cx="27" cy="3" r="2.3" />
      </svg>
      Doc Narrator
    </span>
  )
}
export function IconButton({
  label,
  children,
  onClick,
  active = false,
  disabled = false,
  extra = '',
}: {
  label: string
  children: ReactNode
  onClick: () => void
  active?: boolean
  disabled?: boolean
  extra?: string
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={'icon-btn ' + (active ? 'selected ' : '') + extra}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-wrap">
        <header className="line">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={close}>
            <X />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Busy() {
  return <LoaderCircle className="spin" aria-hidden="true" />
}
export function Choice({
  label,
  value,
  onChange,
  children,
  icon,
}: {
  label: string
  value: string
  onChange: (s: string) => void
  children: ReactNode
  icon?: ReactNode
}) {
  return (
    <label className="choice">
      {icon}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown size={15} />
    </label>
  )
}
export function Cover({ doc }: { doc: RecordInfo }) {
  const art = doc.art % 6
  return (
    <div aria-hidden className={'cover cover-' + art}>
      {art === 0 ? (
        <img src="/art/shore.webp" alt="" />
      ) : (
        <svg viewBox="0 0 68 88" preserveAspectRatio="xMidYMid slice">
          {art === 1 ? (
            <>
              <rect fill="#214b43" width="68" height="88" />
              <circle fill="#ffe6ad" cx="47" cy="21" r="12" />
              {Array.from({ length: 6 }, (_, i) => (
                <g
                  key={i}
                  transform={'translate(' + (9 + i * 10) + ',100) rotate(' + (-33 + i * 11) + ')'}
                  stroke={['#539870', '#91b978', '#cdd78e'][i % 3]}
                  fill={['#539870', '#91b978', '#cdd78e'][i % 3]}
                >
                  <path d="M0 0 Q0 -30 8 -70" fill="none" />
                  {Array.from({ length: 6 }, (_, j) => (
                    <path
                      key={j}
                      d="M0 0q-16-8-12-17Q1-12 0 0"
                      transform={
                        'translate(' +
                        (1 + j) +
                        ',' +
                        (-13 - j * 9) +
                        ') scale(' +
                        (j % 2 ? -1 : 1) +
                        ',1)'
                      }
                    />
                  ))}
                </g>
              ))}
            </>
          ) : art === 2 ? (
            <>
              <rect fill="#e3ae71" width="68" height="88" />
              <circle cx="25" cy="28" r="16" fill="#fff1c2" />
              <path fill="#a14c39" d="M0 61L23 34 45 58 60 37 68 47V88H0Z" />
              <path fill="#582f32" d="M0 59L18 51 35 68 68 50V88H0Z" />
              <path fill="#fae3a4" d="M38 63Q25 73 35 77L48 88H27Q10 75 38 63Z" />
            </>
          ) : art === 3 ? (
            <>
              <rect fill="#29395d" width="68" height="88" />
              <circle fill="#f9d9a6" cx="41" cy="31" r="16" />
              <circle fill="#29395d" cx="47" cy="25" r="15" />
              {Array.from({ length: 28 }, (_, i) => (
                <circle
                  key={i}
                  fill="#fff"
                  cx={5 + ((i * 51) % 60)}
                  cy={5 + ((i * 17) % 51) + (i % 13)}
                  r={i % 3 === 0 ? 1 : 0.5}
                />
              ))}
              <path fill="#796a9e" d="M0 54L28 68 50 51 68 62V88H0Z" />
              <path fill="#152537" d="M0 69L25 57 51 72 68 66V88H0Z" />
            </>
          ) : (
            <>
              <rect width="68" height="88" fill={art === 4 ? '#b95543' : '#2b6080'} />
              <g transform="rotate(-28 34 44)" fill="none" stroke="#fff0d1" strokeWidth="1.3">
                {Array.from({ length: 9 }, (_, i) => (
                  <ellipse key={i} cx={16 + i * 4} cy="44" rx="16" ry="28" />
                ))}
              </g>
            </>
          )}
        </svg>
      )}
      <i />
    </div>
  )
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
