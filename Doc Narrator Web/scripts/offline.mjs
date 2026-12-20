const dir = process.argv[2] || 'dist'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { copyAssets, copyShortcutInstaller, clean } from './files.mjs'
copyAssets(dir)
copyShortcutInstaller(dir)
clean(dir)
const assets = readdirSync(dir, { recursive: true })
  .filter(
    (s) =>
      !s.startsWith('models/') &&
      !s.startsWith('.') &&
      !s.includes('/.') &&
      s !== 'sw.js' &&
      s !== 'release.json' &&
      statSync(dir + '/' + s).isFile(),
  )
  .sort()
const source = readFileSync('scripts/service-worker.js', 'utf8').replace('__RECOVERY_PAGE__', () =>
  JSON.stringify(readFileSync('scripts/update-recovery.html', 'utf8')),
)
const hash = createHash('sha256').update(source)
for (const name of assets) hash.update(name).update(readFileSync(dir + '/' + name))
const version = hash.digest('hex').slice(0, 16)
const page = dir + '/index.html'
writeFileSync(page, readFileSync(page, 'utf8').replace('__BUILD__', version))
const files = Object.fromEntries(
  assets.map((name) => [
    '/' + encodeURI(name),
    createHash('sha256')
      .update(readFileSync(dir + '/' + name))
      .digest('hex'),
  ]),
)
writeFileSync(dir + '/release.json', JSON.stringify({ version, files }))
writeFileSync(dir + '/sw.js', source)
console.log('Offline version', version, assets.length, 'files, excluding optional model weights.')
