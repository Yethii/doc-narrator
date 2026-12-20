import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import packs from '../src/packs.json' with { type: 'json' }
mkdirSync('public/models', { recursive: true })
for (const pack of Object.values(packs)) {
  for (const [path, size, sha] of pack.files) {
    const file = 'public/models/' + path.split('/').pop()
    const hash = createHash('sha256')
    if (existsSync(file)) {
      for await (const chunk of createReadStream(file)) hash.update(chunk)
      if (hash.digest('hex') === sha) {
        console.log('Verified', file)
        continue
      }
    }
    console.log('Fetching', file, size)
    const r = await fetch(pack.base + path, { signal: AbortSignal.timeout(900000) })
    if (!r.ok) throw Error('Model download failed, HTTP ' + r.status)
    await pipeline(r.body, createWriteStream(file + '.part'))
    const check = createHash('sha256')
    for await (const chunk of createReadStream(file + '.part')) check.update(chunk)
    if (check.digest('hex') !== sha) throw Error('Incomplete or incorrect file ' + path)
    renameSync(file + '.part', file)
    console.log('Verified', file)
  }
}
