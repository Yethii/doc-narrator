const version = 'narrator-__VERSION__'
const assets = __ASSETS__
self.addEventListener('message', (event) => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting())
})
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      // Limit parallel transfers so a phone can finish installing on a slow connection.
      for (let i = 0; i < assets.length; i += 8) {
        await cache.addAll(assets.slice(i, i + 8).map((url) => new Request(url, { cache: 'reload' })))
      }
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('narrator-') && name !== version) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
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

self.addEventListener('fetch', (event) => {
  const r = event.request,
    url = new URL(r.url)
  if (r.method === 'POST' && url.origin === location.origin && url.pathname === '/share') {
    event.respondWith(acceptShare(r))
    return
  }
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/models/')) return
  const path = r.mode === 'navigate' && !assets.includes(url.pathname) ? '/index.html' : url.pathname
  if (!assets.includes(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      const saved = await cache.match(path)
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
