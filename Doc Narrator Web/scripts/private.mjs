// Run as a per-user login item. Only the existing private HTTPS origin is allowed.
import { execFileSync, spawn } from 'node:child_process'
import './serve.mjs'

const tailscale = process.argv[2]
function status(...args) {
  return JSON.parse(
    execFileSync(tailscale, [...args, '--json'], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 8000 }),
  )
}
function taken(config) {
  return config?.TCP?.['9443'] || Object.values(config?.Foreground || {}).some(taken)
}
function connect() {
  try {
    const state = status('status')
    const host = state.Self.DNSName.replace(/\.$/, '')
    if (
      state.BackendState === 'Running' &&
      process.env.NARRATOR_ORIGIN === 'https://' + host + ':9443' &&
      !taken(status('serve', 'status'))
    ) {
      const proxy = spawn(tailscale, ['serve', '--https=9443', 'http://127.0.0.1:4186'], {
        stdio: 'ignore',
      })
      proxy.on('error', () => {})
      proxy.once('close', () => setTimeout(connect, 15000))
      return
    }
  } catch {
    /* Tailscale might not be ready at login. */
  }
  setTimeout(connect, 15000)
}
setTimeout(connect, 1000)
