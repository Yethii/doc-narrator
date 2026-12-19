const dir = process.argv[2] || 'dist'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { copyAssets, clean } from './files.mjs'
copyAssets(dir)
clean(dir)
const assets = readdirSync(dir, { recursive: true })
  .filter(
    (s) =>
      !s.startsWith('models/') &&
      !s.startsWith('.') &&
      !s.includes('/.') &&
      s !== 'sw.js' &&
      statSync(dir + '/' + s).isFile(),
  )
  .sort()
const source = readFileSync('scripts/service-worker.js', 'utf8')
const hash = createHash('sha256').update(source)
for (const name of assets) hash.update(name).update(readFileSync(dir + '/' + name))
const version = hash.digest('hex').slice(0, 16)
writeFileSync(
  dir + '/sw.js',
  source
    .replace('__VERSION__', version)
    .replace('__ASSETS__', JSON.stringify(assets.map((a) => '/' + encodeURI(a)))),
)
console.log('Offline version', version, assets.length, 'files, excluding optional model weights.')
