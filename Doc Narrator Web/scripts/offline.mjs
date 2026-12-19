import {createHash} from 'node:crypto'
import {readFileSync, writeFileSync, readdirSync,statSync} from 'node:fs'
import {copyAssets,clean} from './files.mjs'
copyAssets('dist')
clean('dist')
const assets=readdirSync('dist',{recursive:true}).filter(s=>!s.startsWith('models/')&&!s.startsWith('.')&&!s.includes('/.')&&s!=='sw.js'&&statSync('dist/'+s).isFile()).sort()
const source=readFileSync('scripts/service-worker.js','utf8')
const hash=createHash('sha256').update(source)
for(const name of assets)hash.update(name).update(readFileSync('dist/'+name))
const version=hash.digest('hex').slice(0,16)
writeFileSync('dist/sw.js',source.replace('__VERSION__',version).replace('__ASSETS__',JSON.stringify(assets.map(a=>'/'+a))))
console.log('Offline version',version,assets.length,'files, excluding optional model weights.')
