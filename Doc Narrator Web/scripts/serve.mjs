import { macAudio } from './mac-audio.mjs'
import { createServer } from 'node:http'
import { createReadStream, statSync, existsSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

process.umask(0o077)
const root = process.env.WEB_ROOT
  ? resolve(process.env.WEB_ROOT) + sep
  : fileURLToPath(new URL('../dist/', import.meta.url))
const port = Number(process.env.PORT || 4185)
const address = 'http://127.0.0.1:' + port + '/'
if (!existsSync(join(root, 'sw.js'))) throw Error('Build the app with npm run build first.')
const mac = macAudio(root, new URL(address))
const mime = {
  '.shortcut': 'application/octet-stream',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}
const open = () => {
  if (process.argv.includes('--open') && process.platform === 'darwin') spawn('/usr/bin/open', [address])
}
const server = createServer((req, res) => {
  const fail = (status) => {
    res.writeHead(status)
    res.end()
  }
  if (req.url === '/api/narration') {
    mac.handle(req, res).catch(() => {
      if (!res.headersSent) fail(500)
      else res.destroy()
    })
    return
  }
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405)
  let pathname
  try {
    pathname = decodeURIComponent(new URL(req.url, address).pathname)
  } catch {
    return fail(400)
  }
  if (pathname === '/') pathname = '/index.html'
  const path = resolve(root, '.' + pathname)
  if (
    !path.startsWith(root) ||
    pathname.includes('\0') ||
    pathname.split('/').some((p) => p.startsWith('.'))
  )
    return fail(404)
  const info = statSync(path, { throwIfNoEntry: false })
  if (!info?.isFile()) return fail(404)
  if (path.endsWith('.shortcut'))
    res.setHeader('Content-Disposition', 'attachment; filename="Send to Doc Narrator.shortcut"')
  res.setHeader('Content-Type', mime[extname(path)] || 'application/octet-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Doc-Narrator', 'local')
  let start = 0,
    end = info.size - 1
  const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  if (match) {
    start = Number(match[1])
    if (match[2]) end = Math.min(end, Number(match[2]))
    if (start > end) return fail(416)
    res.statusCode = 206
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + info.size)
  }
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD' || !info.size) return res.end()
  const stream = createReadStream(path, { start, end })
  res.on('close', () => stream.destroy())
  stream.on('error', () => res.destroy())
  stream.pipe(res)
})
server.on('error', async (e) => {
  if (
    !process.env.NARRATOR_ORIGIN &&
    e.code === 'EADDRINUSE' &&
    (await fetch(address, { method: 'HEAD' })).headers.get('X-Doc-Narrator') === 'local'
  ) {
    open()
    return
  }
  throw e
})
server.listen(port, '127.0.0.1', () => {
  mac.announce()
  console.log(
    'Doc Narrator is running at ' +
      (port ? address : 'http://127.0.0.1:' + server.address().port + '/') +
      '   Press Control-C to stop.',
  )
  open()
})
