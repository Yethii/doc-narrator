// Layered coastal landscape for the library and its first reading.
import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'
let seed = 3801
const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
function repeat(n, f) {
  return Array.from({ length: n }, (_, i) => f(i)).join('')
}
function coast() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="430" viewBox="0 0 1440 430">
<defs>
<linearGradient id="sky" x2="0.35" y2="1"><stop stop-color="#a7ceca"/><stop offset=".59" stop-color="#f6ebcd"/><stop offset="1" stop-color="#e5dfbd"/></linearGradient>
<linearGradient id="sea" x2=".14" y2="1"><stop stop-color="#acccc0"/><stop offset="1" stop-color="#408985"/></linearGradient>
<linearGradient id="fog"><stop stop-color="#e1ede4"/><stop offset=".27" stop-color="#e1ede4"/><stop offset=".64" stop-color="#e1ede4" stop-opacity="0"/></linearGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#e77c50"/><stop offset="1" stop-color="#ffbd70"/></linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0h1440v430H0z"/>
<circle cx="1052" cy="160" r="84" fill="url(#sun)"/>
<g fill="#fff8df" opacity=".63">
<path d="M490 122q45-16 90-14q35-25 73-22q31-34 78-8q24-9 57 11l52 8-164 4-26 10z"/>
<path d="M1089 104q40-9 71-10q47-26 72-17q27-23 60-14q32-34 71-18l80-35v33l-202 42z"/>
<path d="M892 171q39-7 76-5q14-9 31-1l29-1 18 3-65 2z"/>
<path d="M730 140l170-4-38 6zM1160 119l240-18-61 11z"/>
</g>
<path fill="#b4c6b1" d="M0 178L520 163Q572 144 611 157L659 139 702 137 735 147 783 166 829 163 887 181 918 191 942 190 1018 219H0Z"/>
<path fill="#86ada4" d="M400 140Q481 143 520 161L565 154 630 169 657 167 718 184 777 186 831 202 894 212 954 224H400Z"/>
<path fill="#6a9990" d="M0 171L400 116Q471 124 512 152L535 149 600 185 673 190 743 207 761 216 832 226H0Z"/>
<path fill="#adc1ac" d="M1440 120L1371 143 1308 171 1297 168 1256 175 1159 212 1110 222H1440Z"/>
<path fill="#789f92" d="M1440 155L1361 171 1345 185 1315 182 1286 197 1245 206 1208 224H1440Z"/>
<path fill="url(#sea)" d="M0 221H1440V430H0Z"/>
<path fill="#fff2c9" d="M778 222l403-1-71 4 28 3-186-2z"/>
${repeat(200, () => {
  const y = 223 + r() * 208
  const x = 450 + r() * 1020
  const width = 4 + r() * 84
  return (
    '<path opacity="' +
    (0.09 + r() * 0.36) +
    '" fill="' +
    (r() < 0.7 ? '#f5f5d8' : '#327572') +
    '" d="M' +
    x +
    ' ' +
    y +
    'l' +
    width +
    ' -0.7 -' +
    width * 0.81 +
    ' ' +
    (r() * 2 + 1) +
    'z"/>'
  )
})}
${repeat(95, () => {
  const y = r() * 177
  const x = 1052 + (r() - 0.5) * (110 + y * 1.12)
  return (
    '<path opacity="' +
    (0.26 + r() * 0.55) +
    '" stroke="#fff0c1" stroke-width="' +
    (1 + r() * 2) +
    '" d="M' +
    x +
    ' ' +
    (222 + y) +
    'h' +
    (2 + r() * 36) +
    '"/>'
  )
})}
<path fill="#508781" d="M0 154L447 141 503 173 567 182 603 203 665 214 681 227 747 235 770 251 838 255 874 266 775 268 690 264 599 282H0Z"/>
<path fill="#346962" d="M0 160L464 165 527 178 606 219 629 242 684 255 703 269 753 268 766 288 725 307 586 394 0 420Z"/>
<g fill="#fffae4"><path d="M923 280l-2-42-22 42zM925 245l15 33-14 1z"/><path d="M822 238l-1-22-12 22z"/></g>
<path fill="#345e57" d="M894 282h51l-11 6h-33zM807 240h22l-5 3h-13z"/>
<path fill="#31736d" d="M1440 187L1385 192 1359 207 1315 206 1286 221 1255 224 1249 238 1210 244 1193 259 1167 265 1154 281 1119 292 1104 309 1054 318 1010 345 1132 381 1440 425Z"/>
<path fill="#1d554e" d="M1440 204L1401 198 1358 216 1306 215 1274 226 1235 246 1198 260 1156 290 1114 312 1080 340 1001 366 964 394 908 404 878 430H1440Z"/>
<path fill="#e5b363" d="M1440 213Q1341 204 1309 225L1221 244 1246 227 1253 212 1301 198 1340 193 1398 193 1440 181Z"/>
<path fill="#8a9c57" d="M1440 219Q1331 213 1284 239L1250 243 1184 275 1206 250 1233 237 1273 231 1325 213 1385 202 1440 186Z"/>
<path fill="#46775c" d="M1440 234L1397 223 1361 232 1315 236 1282 251 1244 260 1207 279 1178 285 1161 289 1204 257 1267 238 1343 218 1434 198Z"/>
<g transform="translate(1301 204)">
<path fill="#fffae3" d="M-18 0l9-88H9L20 0Z"/><path fill="#b3c6b5" d="M1-88H9L20 0H5Z"/>
<path fill="#d37246" d="M-12-62L-10-78H11L13-62Z"/><path fill="#224d48" d="M-4 0v-16q4-6 8 0V0M-2-34v-9h4v9M-2-65v-8h4v8M-16-88v-5h32v5M-11-95v-18h22v18Z"/>
<path fill="#fcdc95" d="M-8-111h6v15h-6zM1-111h7v15H1Z"/>
<path fill="#ad583c" d="M-15-113L0-126 15-113Z"/>
<path stroke="#31514a" stroke-width="1.5" d="M0-132v10M-15-100h30M-15-100v8M15-100v8"/>
<path fill="#fff0cc" d="M-61 11v-18l15-11 11 9h24V6Z"/>
<path fill="#b55a35" d="M-66-5l18-16h28l13 14h-28l-13-10-13 12z"/>
<path fill="#365c51" d="M-50 8V-3h6V8M-37 3v-6h5v6M-27 2v-6h5v6"/>
</g>
${repeat(11, (i) => {
  const x = 1350 + i * 11,
    y = 201 - r() * 12,
    h = 17 + r() * 45
  return (
    '<path d="M' +
    x +
    ' ' +
    y +
    'l-8 0 5 -14 -4 1 5 -12 -3 1 6 -' +
    h * 0.62 +
    ' 6 ' +
    h * 0.62 +
    ' -2 -1 5 14 -4 -2 6 13Z" fill="#24534b"/>'
  )
})}
<path fill="#163f3b" d="M1440 243L1371 259 1290 293 1251 318 1229 321 1151 353 1114 356 1071 378 1011 391 981 414 921 430H1440Z"/>
<path fill="#788e4f" d="M1440 236Q1334 251 1276 291L1302 285 1222 323 1307 307 1381 265 1440 277Z"/>
<path fill="#c4a95f" d="M1440 277Q1405 254 1309 301Q1264 322 1237 337Q1353 296 1440 297Z"/>
<path fill="#345e44" d="M1440 285Q1283 280 1184 380Q1277 329 1440 313Z"/>
<path fill="#0d3334" d="M1440 330L1342 344 1317 350 1277 347 1234 365 1190 367 1137 392 1092 395 1031 430H1440Z"/>
${repeat(250, (i) => {
  const x = 1070 + r() * 399,
    y = 437 - (x - 1070) * 0.29 + r() * 30,
    h = 16 + r() * 57,
    dx = -(r() - 0.2) * 22
  return (
    '<path fill="' +
    ['#214d3c', '#315e43', '#123d37', '#0c3633', '#567246'][i % 5] +
    '" d="M' +
    x +
    ' ' +
    y +
    'q0 -' +
    h * 0.5 +
    ' ' +
    dx +
    ' -' +
    h +
    'q' +
    (8 - dx) +
    ' ' +
    h * 0.6 +
    ' 4 ' +
    h +
    '"/>' +
    (i % 5
      ? ''
      : '<circle cx="' +
        (x + dx) +
        '" cy="' +
        (y - h) +
        '" r="' +
        (1 + r() * 4) +
        '" fill="' +
        (i % 2 ? '#ef9c52' : '#ffe5a1') +
        '"/>')
  )
})}
<path fill="#154b47" d="M0 266L430 200Q540 245 586 310L647 345 704 358 738 388 813 407 835 430H0Z"/>
<g fill="#254c47">${[
    [842, 107, 1.4],
    [916, 77, 0.95],
    [886, 134, 0.65],
    [1128, 136, 0.9],
    [1149, 119, 0.58],
  ]
    .map(
      ([x, y, k]) =>
        '<path transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        k +
        ')" d="M-19-7Q-3-4 0 1Q7-10 21-9Q7-6 1 5L-2 5Q-6-2-19-7"/>',
    )
    .join('')}</g>
<path fill="url(#fog)" d="M0 0h1440v430H0z"/>
</svg>`
}
const svg = coast()
const image = new Resvg(svg, { fitTo: { mode: 'width', value: 2160 } }).render()
const pixels = image.pixels
// Print grain is generated once, not animated on the user's phone.
import { createCanvas, ImageData } from '@napi-rs/canvas'
for (let i = 0; i < pixels.length; i += 4) {
  const h = (r() + r() - 1) * 17
  for (let c = 0; c < 3; c++) pixels[i + c] = Math.min(255, Math.max(0, pixels[i + c] + h))
}
const canvas = createCanvas(image.width, image.height)
const context = canvas.getContext('2d')
context.putImageData(new ImageData(new Uint8ClampedArray(pixels), image.width, image.height), 0, 0)
writeFileSync('public/art/shore.webp', canvas.toBuffer('image/webp', 90))
