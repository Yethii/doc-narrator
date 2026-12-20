import { chromium, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
mkdirSync('test-results', { recursive: true })
import { execFileSync } from 'node:child_process'
const b = await (process.env.WEBKIT ? webkit : chromium).launch()
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  const tap = (name) => p.getByRole('button', { name, exact: true }).tap()
  await p.goto(process.env.NARRATOR_ORIGIN)
  await p.waitForFunction(
    () => document.querySelector('.connection')?.innerText === 'Offline ready',
    null,
    { timeout: 70000 },
  )
  await tap('Add document')
  if (process.env.PAPER_PATH) await p.locator('input[type=file]').setInputFiles(process.env.PAPER_PATH)
  else {
    await tap('Web link')
    await p.locator('input[inputmode=url]').fill('https://arxiv.org/pdf/2606.23444')
    await tap('Add to library')
  }
  await p.locator('canvas,.error').first().waitFor()
  if (await p.locator('.error').count()) throw Error(await p.locator('.error').first().innerText())
  const doc = await p.evaluate(
    () =>
      new Promise((res) => {
        let req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          let all = req.result.transaction('docs').objectStore('docs').getAll()
          all.onsuccess = () => res(all.result.find((d) => d.kind === 'PDF'))
        }
      }),
  )
  console.log(
    doc.title,
    doc.pageCount,
    doc.parts.length,
    doc.parts
      .map((x) => x.text)
      .join(' ')
      .split(/\s+/).length,
  )
  if (doc.pageCount !== 18) throw Error('Unexpected PDF version')
  for (const page of [1, 2, 5, 9]) {
    await p.getByLabel('Page', { exact: true }).selectOption(String(page))
    await p.locator('[data-pdf-page="' + page + '"] canvas').waitFor()
    await p.screenshot({ path: 'test-results/dn-arxiv' + page + '.png' })
  }
  if (process.env.RECORD) {
    const { recordingLines } = await import('../src/audio/paper.ts')
    const lines = recordingLines(doc, true)
    await p.getByLabel('Page', { exact: true }).selectOption('1')
    await tap('Process on Mac')
    await p
      .getByLabel('Code from Show Mac Code.command')
      .fill(
        execFileSync(process.execPath, ['scripts/show-code.mjs'], { encoding: 'utf8' }).match(
          /[0-9]{8}/,
        )[0],
      )
    const voice = await p.getByLabel('Mac voice').inputValue()
    console.log('Mac voice', voice, 'paper', await p.getByLabel('Paper narration').isChecked())
    if (voice !== 'af_heart') throw Error('Kokoro Heart unavailable')
    const started = Date.now()
    const submitted = p.waitForRequest(
      (req) =>
        req.method() === 'POST' &&
        req.url().endsWith('/api/narration') &&
        req.postDataJSON()?.action === 'start',
    )
    await tap('Prepare on Mac')
    const envelope = (await submitted).postDataJSON()
    if (!envelope.box || envelope.lines || envelope.title) throw Error('Expected encrypted content')
    await p.waitForFunction(() => !!localStorage.getItem('macRecording'))
    await p.reload()
    await p.locator('.prep').waitFor()
    await tap('Show audio progress')
    let n = 0
    while ((await p.locator('.prep').count()) && n < 360) {
      if (n++ % 2 === 0) console.log(await p.locator('.prep-details').innerText())
      await p.waitForTimeout(1500)
    }
    console.log('elapsed', (Date.now() - started) / 1000, await p.locator('.toast').allTextContents())
    await p.locator('.voice-btn').getByText('Saved audio').waitFor({ state: 'attached' })
    const timing = await p.evaluate(
      (id) =>
        new Promise((res) => {
          const req = indexedDB.open('doc-narrator')
          req.onsuccess = () => {
            const tx = req.result.transaction(['docs', 'tracks'])
            const record = tx.objectStore('docs').get(id)
            record.onsuccess = () => {
              const track = tx.objectStore('tracks').get(record.result.activeRecording)
              track.onsuccess = () => {
                const { starts, duration } = track.result
                res({ starts, duration })
              }
            }
          }
        }),
      doc.id,
    )
    const { starts, duration } = timing
    if (lines.length !== starts.length || lines.length !== doc.parts.length)
      throw Error('Cue count mismatch')
    const gaps = lines.filter((line, i) => Boolean(line) !== (starts[i + 1] ?? duration) > starts[i])
    console.log(
      'Retained',
      lines.filter(Boolean).length,
      'timing mismatches',
      gaps.length,
      'duration',
      duration,
    )
    if (gaps.length) throw Error('Invalid cue durations')
    await p.context().setOffline(true)
    await p.reload()
    await tap('Audio options')
    const download = p.waitForEvent('download')
    await tap('Export MP3')
    await (await download).delete()
    await tap('Close')
    const i = doc.parts.findIndex((x) => x.page === 2)
    await p
      .getByLabel('Read sentence ' + (i - 1), { exact: true })
      .first()
      .tap()
    await p.waitForFunction(
      (idx) =>
        document.querySelector('.status-line')?.textContent.includes('Sentence ' + (idx + 1) + ' of'),
      i,
      { timeout: 60000 },
    )
    console.log('offline crossed page boundary', i, await p.locator('.status-line').innerText())
    await p.screenshot({ path: 'test-results/dn-cross.png' })
    await tap('Pause')
    await p.getByLabel('Page', { exact: true }).selectOption('16')
    const last = doc.parts.findIndex((x) => x.text === 'REFERENCES')
    if (last === -1) throw Error('Expected reference section')
    await p
      .getByLabel('Read sentence ' + last, { exact: true })
      .first()
      .tap()
    await p.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 45000 })
    console.log('Finished after conclusion', await p.locator('.timeline').innerText())
    await p.context().setOffline(false)
    await tap('Process on Mac')
    await tap('Unpair')
    await p.getByLabel('Code from Show Mac Code.command').waitFor()
  }
} finally {
  await b.close()
}
