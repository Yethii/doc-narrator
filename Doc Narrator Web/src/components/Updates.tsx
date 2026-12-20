import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from './Common'

const build = document.documentElement.dataset.build
export function useUpdates(enabled: boolean) {
  const [message, setMessage] = useState('')
  const [available, setAvailable] = useState('')
  const [later, setLater] = useState('')
  const [installing, setInstalling] = useState(false)
  const checking = useRef(false)
  const check = useCallback(
    async (manual = false) => {
      if (checking.current || installing) return
      checking.current = true
      if (manual) setMessage('Checking for updates…')
      try {
        const res = await fetch('/release.json', {
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        })
        const version = (await res.json()).version
        if (!res.ok || !/^[a-f0-9]{16}$/.test(version)) throw Error()
        setAvailable(version === build ? '' : version)
        if (version !== build && !manual)
          setMessage((prev) =>
            prev.startsWith('Update incomplete') ? prev : 'Install now or keep your current version.',
          )
        if (manual || version === build)
          setMessage(version === build ? 'You have the latest version.' : 'Update ready.')
      } catch {
        setMessage('Mac unreachable. Check Tailscale. Your offline copy is still available.')
      } finally {
        checking.current = false
      }
    },
    [installing],
  )
  useEffect(() => {
    if (!enabled || installing) return
    const resume = () => {
      if (!document.hidden) void check()
    }
    resume()
    const timer = setInterval(resume, 5 * 60 * 1000)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
    }
  }, [enabled, installing, check])
  function apply() {
    const worker = navigator.serviceWorker?.controller
    if (!worker || !available || installing) {
      setMessage('Reopen the app while connected and try again.')
      return
    }
    setInstalling(true)
    setMessage('Installing update…')
    const channel = new MessageChannel()
    const fail = () => {
      clearTimeout(timer)
      channel.port1.close()
      setMessage('Update incomplete. Reconnect and try again.')
      setInstalling(false)
    }
    let timer = setTimeout(fail, 90000)
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer)
      if (data.error) return fail()
      if (data.ready) return location.reload()
      setMessage('Installing update · ' + Math.floor((data.done / data.total) * 100) + '%')
      timer = setTimeout(fail, 90000)
    }
    try {
      worker.postMessage({ action: 'approve-release', version: available }, [channel.port2])
    } catch {
      fail()
    }
  }
  return {
    message,
    available,
    installing,
    show: !!available && available !== later,
    check,
    apply,
    defer: () => setLater(available),
  }
}
export type UpdateState = ReturnType<typeof useUpdates>
export function Updates({
  update,
  busy,
  settings = false,
}: {
  update: UpdateState
  busy: boolean
  settings?: boolean
}) {
  const { available, message, installing, apply, check, defer } = update
  if (!settings && installing)
    return (
      <Dialog title="Updating Doc Narrator" close={() => {}}>
        <p role="status">{message}</p>
      </Dialog>
    )
  return (
    <div className={settings ? 'stack update-settings' : 'update-banner'}>
      <div>
        <strong>{settings ? 'Doc Narrator · ' + build?.slice(0, 8) : 'Update available'}</strong>
        <p role="status">
          {busy && available
            ? 'Pause playback and finish preparing audio first.'
            : message || 'Checks automatically when you open the app.'}
        </p>
      </div>
      <div className="controls">
        {!settings && (
          <button className="text-link" onClick={defer}>
            Later
          </button>
        )}
        <button
          className={available ? 'primary' : 'soft-btn'}
          disabled={installing || (!!available && busy) || message === 'Checking for updates…'}
          onClick={available ? apply : () => void check(true)}
        >
          {available ? 'Update and reopen' : 'Check for updates'}
        </button>
      </div>
    </div>
  )
}
