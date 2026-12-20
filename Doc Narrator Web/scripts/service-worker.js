// The browser can replace a worker when the last window closes. Keep the approved
// app release separate, so dismissing an update survives a cold start.
const metadata = 'doc-app-release'
const pointer = '/active-release'
let current
async function active() {
  if (!current) current = await (await (await caches.open(metadata)).match(pointer))?.json()
  return current
}
async function matches(response, hash) {
  if (!response?.ok || response.status !== 200) return false
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') === hash
}
async function install(expected, progress) {
  const previous = await active()
  const response = await fetch('/release.json', { cache: 'no-store', redirect: 'error' })
  if (!response.ok) throw Error('Release unavailable')
  const { version, files } = await response.json()
  if (!/^[a-f0-9]{16}$/.test(version) || (expected && version !== expected) || !files?.['/index.html'])
    throw Error('Release changed')
  if (version === previous?.version) return
  const cacheName = 'narrator-' + version
  const cache = await caches.open(cacheName)
  const old = previous && (await caches.open(previous.cacheName))
  const paths = Object.keys(files)
  let done = 0
  async function save(path) {
    if (!path.startsWith('/') || new URL(path, location.origin).origin !== location.origin) throw Error()
    const hash = files[path]
    // On the first upgrade even the old, unversioned cache can supply large WASM files.
    let item = old ? previous.files[path] === hash && (await old.match(path)) : await caches.match(path)
    if (!item || (!old && !(await matches(item, hash)))) {
      item = await fetch(path, { cache: 'no-store', redirect: 'error' })
      if (!(await matches(item, hash))) throw Error('Incomplete release')
    }
    await cache.put(path, item)
    progress?.(++done, paths.length)
  }
  for (let i = 0; i < paths.length; i += 6) await Promise.all(paths.slice(i, i + 6).map(save))
  const next = { version, files, cacheName }
  // Only switch once all the assets are available offline.
  await (await caches.open(metadata)).put(pointer, new Response(JSON.stringify(next)))
  current = next
  for (const name of await caches.keys())
    if (name.startsWith('narrator-') && name !== cacheName && name !== previous?.cacheName)
      await caches.delete(name)
}
let updating = false
self.addEventListener('message', (event) => {
  const port = event.ports[0]
  if (event.data?.action !== 'approve-release' || !port) return
  if (updating) return port.postMessage({ error: true })
  updating = true
  event.waitUntil(
    install(event.data.version, (done, total) => port.postMessage({ done, total }))
      .then(
        () => port.postMessage({ ready: true }),
        () => port.postMessage({ error: true }),
      )
      .finally(() => {
        updating = false
      }),
  )
})
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      if (!(await active())) await install()
      // Old clients have no listener for an update prompt. Take control for their next
      // navigation without reloading a reader, draft or audio job in progress.
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
// Installed browsers deliver multipart shares as a navigation. Never forward the POST.
async function acceptShare(request) {
  try {
    if (
      request.headers.get('Sec-Fetch-Site') === 'cross-site' ||
      !request.headers.get('Content-Type')?.startsWith('multipart/form-data')
    )
      throw Error()
    const cache = await caches.open('doc-share-inbox')
    const token = crypto.randomUUID()
    const key = '/incoming/' + token
    const now = Date.now()
    for (const old of await cache.keys()) {
      const saved = await cache.match(old)
      if (saved && Number(saved.headers.get('X-Saved')) < now - 3600000) await cache.delete(old)
    }
    await cache.put(
      key,
      new Response(await request.blob(), {
        headers: {
          'Content-Type': request.headers.get('Content-Type'),
          'X-Saved': String(now),
        },
      }),
    )
    return Response.redirect(location.origin + '/?share=' + token, 303)
  } catch {
    return Response.redirect(location.origin + '/?share=error', 303)
  }
}

// These cached releases can resume a recording before their UI loads and then
// disable approval indefinitely. Offer a choice before booting them. Never
// change the active release until the user explicitly approves installation.
async function recoveryPage(previous) {
  try {
    const res = await fetch('/release.json', {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return
    const { version } = await res.json()
    if (!/^[a-f0-9]{16}$/.test(version) || version === previous) return
    const html = __RECOVERY_PAGE__
    return new Response(html.replace('__VERSION__', version), {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  } catch {
    // Offline or unavailable host. Launch the existing approved copy.
  }
}

self.addEventListener('fetch', (event) => {
  const r = event.request,
    url = new URL(r.url)
  if (r.method === 'POST' && url.origin === location.origin && url.pathname === '/share') {
    event.respondWith(acceptShare(r))
    return
  }
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/models/')) return
  if (url.pathname === '/release.json' || url.pathname.startsWith('/api/')) return
  event.respondWith(
    (async () => {
      const release = await active()
      if (!release) return fetch(r)
      const path = r.mode === 'navigate' && !release.files[url.pathname] ? '/index.html' : url.pathname
      if (
        r.mode === 'navigate' &&
        path === '/index.html' &&
        !url.searchParams.has('share') &&
        !url.searchParams.has('keep-release') &&
        ['b0629c338c2c8763', '6ba9fac3eb62b141'].includes(release.version)
      ) {
        const page = await recoveryPage(release.version)
        if (page) return page
      }
      const saved = release.files[path]
        ? await (await caches.open(release.cacheName)).match(path)
        : path.startsWith('/assets/')
          ? await caches.match(path)
          : undefined
      if (saved) {
        const range = r.headers.get('Range')
        if (range && /^bytes=\d+-\d*$/.test(range)) {
          const [from, to] = range.slice(6).split('-')
          const blob = await saved.blob()
          const start = Number(from),
            end = to ? Math.min(blob.size - 1, Number(to)) : blob.size - 1
          if (start > end)
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': 'bytes */' + blob.size },
            })
          return new Response(blob.slice(start, end + 1, blob.type), {
            status: 206,
            headers: {
              'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(end - start + 1),
              'Content-Type': blob.type,
            },
          })
        }
        return saved
      }
      return fetch(r)
    })(),
  )
})
