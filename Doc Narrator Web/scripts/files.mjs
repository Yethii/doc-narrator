import { copyFileSync, mkdirSync, cpSync, rmSync, readdirSync, existsSync } from 'node:fs'
import { basename, join } from 'node:path'
const filter = (src) => !basename(src).startsWith('._') && !['.DS_Store', '.git'].includes(basename(src))
export function copyAssets(dir) {
  for (const folder of ['standard_fonts', 'wasm', 'iccs', 'cmaps'])
    cpSync('node_modules/pdfjs-dist/' + folder, dir + '/pdf/' + folder, { recursive: true, filter })
}
export function clean(dir) {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name)
    if (!filter(p)) {
      if (existsSync(p)) rmSync(p, { force: true, recursive: true })
    } else if (name.isDirectory()) clean(p)
  }
}
if (process.argv[2] === 'dev') copyAssets('public')

// The first offline reader maps every navigation outside /models/ to its
// library. Keep a download address that works before that reader updates.
export function copyShortcutInstaller(dir) {
  mkdirSync(join(dir, 'models'), { recursive: true })
  copyFileSync(
    join(dir, 'Send to Doc Narrator.shortcut'),
    join(dir, 'models', 'Send-to-Doc-Narrator.shortcut'),
  )
}
