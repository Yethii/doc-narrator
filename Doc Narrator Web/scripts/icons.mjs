import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync } from 'node:fs'
const svg = readFileSync('public/icon.svg', 'utf-8')
for (const n of [180, 192, 512, 'maskable']) {
  const src =
    n === 'maskable'
      ? svg
          .replace('0 0 100 100', '-12 -12 124 124')
          .replace('<rect', '<rect x="-12" y="-12" width="124" height="124" fill="#17594f"/><rect')
      : svg
  const png = new Resvg(src, { fitTo: { mode: 'width', value: Number(n) || 512 } }).render().asPng()
  writeFileSync('public/' + (n === 'maskable' ? n : 'icon-' + n) + '.png', png)
}
