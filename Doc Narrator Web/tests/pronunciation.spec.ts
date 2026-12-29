import { expect, test, type Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import nacl from 'tweetnacl'
import { button, nav, ready } from './steps'

type VoiceProbe = typeof window & {
  jobs: string[]
  utterance: {
    text: string
    onboundary: (event: { charIndex: number }) => void
  }
}

async function paste(p: Page, text: string) {
  await button(p, 'Add document').tap()
  await button(p, 'Paste text').tap()
  await p.getByPlaceholder('Untitled document').fill('Study notes')
  await p.locator('textarea').fill(text)
  await button(p, 'Add to library').tap()
  await expect(p.locator('.status-line')).toContainText('Sentence 1')
}
async function dictionary(p: Page) {
  await button(p, 'Pronunciation dictionary').tap()
  await expect(p.getByRole('dialog', { name: 'Pronunciations' })).toBeVisible()
}
async function add(p: Page, term: string, spoken: string) {
  await p.getByLabel('Written term').fill(term)
  await p.getByLabel('Say as').fill(spoken)
  await button(p, 'Add pronunciation').tap()
  await expect(button(p, 'Edit ' + term)).toBeVisible()
}
async function closeBoth(p: Page) {
  await button(p, 'Close').tap()
  await button(p, 'Close').tap()
}

test('offline dictionary previews literal whole terms, persists edits and preserves system speech indexes', async ({
  page: p,
}, info) => {
  // Headless browsers may have no local OS voices. Exercise the real app's
  // SpeechSynthesis boundary handling with a deterministic platform stand-in.
  await p.addInitScript(() => {
    const service = Object.assign(new EventTarget(), {
      getVoices: () => [{ localService: true, voiceURI: 'test', name: 'Test', lang: 'en-US' }],
      speak(line: SpeechSynthesisUtterance) {
        Object.assign(window, { utterance: line })
        line.onstart?.(new Event('start') as SpeechSynthesisEvent)
      },
      cancel() {},
    })
    Object.defineProperty(window, 'speechSynthesis', { value: service })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(public text: string) {}
      },
    })
  })
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await paste(p, 'Siobhán studies MRI and C++. MRI results came back.')
  await p.locator('.voice-btn').tap()
  await dictionary(p)
  await add(p, 'MRI', 'M R I')
  await add(p, 'C++', 'C plus plus')
  await add(p, 'MRI results', 'scan results')
  await add(p, 'Shiv', 'another word')
  await p.getByLabel('Written term').fill('Siobhán')
  await p.getByLabel('Say as').fill('Shiv awn')
  const output = p.getByLabel('Spoken preview')
  await expect(output).toHaveText('Shiv awn studies M R I and C plus plus.')
  await p.getByLabel('Preview text').fill('Siobhán, MRI results. MRI, mri, MRIs, éMRI, MRI2, C++!')
  await expect(output).toHaveText('Shiv awn, scan results. M R I, mri, MRIs, éMRI, MRI2, C plus plus!')
  await button(p, 'Listen · Device voice').tap()
  const utterance = () => p.evaluate(() => (window as VoiceProbe).utterance.text)
  expect(await utterance()).toBe(await output.textContent())
  await button(p, 'Stop preview').tap()
  await button(p, 'Add pronunciation').tap()
  await p.getByLabel('Written term').fill(' MRI ')
  await p.getByLabel('Say as').fill('duplicate')
  await expect(button(p, 'Add pronunciation')).toBeDisabled()
  await button(p, 'Edit MRI').tap()
  await p.getByLabel('Say as').fill('magnetic resonance imaging')
  await button(p, 'Save changes').tap()
  await button(p, 'Delete Shiv').tap()
  await button(p, 'Confirm deletion').tap()
  await expect(button(p, 'Edit Shiv')).toHaveCount(0)
  await p.reload()
  await expect(p.getByText('Siobhán studies MRI and C++.', { exact: true })).toBeVisible()
  await button(p, 'Play').tap()
  const first = 'Shiv awn studies magnetic resonance imaging and C plus plus.'
  expect(await utterance()).toBe(first + ' scan results came back.')
  await p.evaluate(
    (charIndex) => (window as VoiceProbe).utterance.onboundary({ charIndex }),
    first.length,
  )
  await expect(p.locator('.status-line')).toContainText('Sentence 1')
  await p.evaluate(
    (charIndex) => (window as VoiceProbe).utterance.onboundary({ charIndex }),
    first.length + 1,
  )
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  await p.locator('.voice-btn').tap()
  await dictionary(p)
  await button(p, 'Edit MRI results').tap()
  await expect(p.getByLabel('Say as')).toHaveValue('scan results')
  await expect(p.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).resolves.toBe(
    true,
  )
  await p.screenshot({ path: info.outputPath('dictionary.png') })
  await button(p, 'Delete MRI results').tap()
  await button(p, 'Confirm deletion').tap()
  await closeBoth(p)
  await button(p, 'Play').tap()
  expect(await utterance()).toBe('magnetic resonance imaging results came back.')
})

test.describe('Paired Mac', () => {
  // WebKit bypasses Playwright route handlers once a service worker takes control.
  test.use({ serviceWorkers: 'block' })
  for (const paper of [false, true]) {
    test(
      'Mac request retains ' +
        (paper ? 'skipped paper cues' : 'sentence indexes') +
        ' and sends only spoken text',
      async ({ page: p }) => {
        const pair = nacl.box.keyPair()
        const received: unknown[] = []
        await p.route('**/api/narration', async (route) => {
          const data = route.request().postDataJSON()
          if (data.action === 'check')
            return route.fulfill({
              json: { engine: 'kokoro-mlx-bf16', pair: false },
            })
          if (data.action === 'open')
            return route.fulfill({
              json: {
                id: 'test-job',
                publicKey: Buffer.from(pair.publicKey).toString('base64'),
              },
            })
          if (data.action === 'start') {
            const box = Buffer.from(data.box, 'base64')
            const opened = nacl.box.open(
              box.subarray(56),
              box.subarray(32, 56),
              box.subarray(0, 32),
              pair.secretKey,
            )
            received.push(JSON.parse(new TextDecoder().decode(opened!)))
          }
          return route.fulfill({ json: { completed: 0 } })
        })
        await p.goto('/')
        await expect(button(p, 'Add document')).toBeVisible()
        await nav(p, 'Settings')
        await dictionary(p)
        await add(p, 'CRISPR', 'crisper')
        await add(p, 'unused', 'never transmitted')
        await closeBoth(p)
        if (paper) {
          const file = await PDFDocument.create()
          const sheet = file.addPage()
          const labels = ['Abstract', 'CRISPR works [1].', 'References', 'CRISPR paper.']
          labels.forEach((line, index) => sheet.drawText(line, { x: 40, y: 700 - index * 50, size: 14 }))
          await button(p, 'Add document').tap()
          await p.getByLabel('Select files').setInputFiles({
            name: 'Research.pdf',
            mimeType: 'application/pdf',
            buffer: Buffer.from(await file.save()),
          })
          await expect(p.locator('.status-line')).toContainText('Sentence 1 of 4')
          await button(p, 'Open reading view').tap()
          await expect(p.locator('.sentence')).toHaveText(labels)
        } else await paste(p, 'CRISPR works. Use CRISPR again.')
        await p.locator('.voice-btn').tap()
        await button(p, 'Prepare on Mac').tap()
        await expect
          .poll(() => received)
          .toEqual([
            {
              voice: 'af_heart',
              lines: paper
                ? ['Abstract', 'crisper works.', '', '']
                : ['crisper works.', 'Use crisper again.'],
            },
          ])
        await button(p, 'Show audio progress').tap()
        await button(p, 'Cancel preparation').tap()
        await expect(button(p, 'Show audio progress')).toHaveCount(0)
      },
    )
  }
})

async function installVoice(p: Page) {
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
}

async function observeVoice(p: Page) {
  await p.addInitScript(() => {
    const jobs: string[] = []
    Object.assign(window, { jobs })
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data, ...args: unknown[]) {
      if (data.lines) jobs.push(...data.lines)
      Reflect.apply(send, this, [data, ...args])
    }
  })
}

async function tracks(p: Page) {
  return p.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const req = indexedDB.open('doc-narrator')
      req.onsuccess = () => resolve(req.result)
    })
    const rows = await new Promise<Array<{ starts: number[]; data: ArrayBuffer }>>((resolve) => {
      const get = db.transaction('tracks').objectStore('tracks').getAll()
      get.onsuccess = () => resolve(get.result)
    })
    db.close()
    return Promise.all(
      rows.map(async ({ starts, data }) => ({
        starts,
        size: data.byteLength,
        hash: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))),
      })),
    )
  })
}
test('real offline Kokoro refreshes live clips and prepares a new MP3 without changing the first', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  await observeVoice(p)
  await installVoice(p)
  await paste(p, 'MRI is ready. The scan is next.')
  const jobs = () => p.evaluate(() => (window as VoiceProbe).jobs)
  await expect.poll(jobs).toContain('The scan is next.')
  await button(p, 'Play').tap()
  await expect(p.locator('audio').first()).toHaveJSProperty('paused', false)
  await button(p, 'Pause').tap()
  await button(p, 'Voice and saved audio').tap()
  await dictionary(p)
  await p.getByLabel('Written term').fill('MRI')
  await p.getByLabel('Say as').fill('M R I')
  await p.getByLabel('Preview text').fill('Test MRI.')
  await button(p, 'Listen · Heart').tap()
  await expect.poll(jobs).toContain('Test M R I.')
  await expect(button(p, 'Listen · Heart')).toBeVisible({ timeout: 60000 })
  await expect(p.getByRole('alert')).toHaveCount(0)
  await button(p, 'Add pronunciation').tap()
  await closeBoth(p)
  await button(p, 'Play').tap()
  await expect.poll(jobs).toContain('M R I is ready.')
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
  await expect(button(p, 'Play')).toBeVisible()
  await button(p, 'Previous sentence').tap()
  await button(p, 'Voice and saved audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio')
  const [first] = await tracks(p)
  expect(first.starts).toHaveLength(2)
  expect(first.size).toBeGreaterThan(10000)
  await p.reload()
  await button(p, 'Voice and saved audio').tap()
  await dictionary(p)
  await button(p, 'Edit MRI').tap()
  await p.getByLabel('Say as').fill('magnetic resonance imaging')
  await button(p, 'Save changes').tap()
  await button(p, 'Close').tap()
  await button(p, 'New recording').tap()
  await button(p, 'Add recording on this device').tap()
  await expect.poll(jobs).toContain('magnetic resonance imaging is ready.')
  await expect.poll(async () => (await tracks(p)).length, { timeout: 60000 }).toBe(2)
  const saved = await tracks(p)
  expect(saved).toContainEqual(first)
  expect(saved.filter((t) => t.size !== first.size)).toHaveLength(1)
  await p.reload()
  await expect(p.locator('.sentence')).toHaveText(['MRI is ready.', 'The scan is next.'])
  await button(p, 'Voice and saved audio').tap()
  await expect(p.locator('article.source-row')).toHaveCount(2)
  await p
    .locator('article.source-row')
    .last()
    .getByRole('button', { name: 'Play Heart recording' })
    .tap()
  await expect(p.locator('audio').first()).toHaveJSProperty('paused', false)
  await expect(p.locator('.status-line')).toContainText('Sentence 2')
})

test('a reload restarts a mismatched device draft instead of joining different pronunciations', async ({
  page: p,
}) => {
  test.setTimeout(180000)
  await observeVoice(p)
  await installVoice(p)
  await paste(p, 'MRI begins. The test continues. We are done.')
  // Use a different recording voice so playback prefetch cannot fulfill the
  // request. Interrupt the second job after the first real MP3 is committed.
  await p.evaluate(() => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data, ...args: unknown[]) {
      if (data.voice === 'am_michael' && data.lines?.[0] === 'The test continues.') return
      Reflect.apply(send, this, [data, ...args])
    }
  })
  await button(p, 'Voice and saved audio').tap()
  await p.getByRole('button', { name: /Michael/ }).tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.prep')).toHaveAttribute('title', /Sentence 2 of 3/, {
    timeout: 60000,
  })
  // Restore the metadata format of the previous release over real saved audio.
  await p.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('doc-narrator')
        req.onsuccess = () => {
          const tx = req.result.transaction('meta', 'readwrite')
          const store = tx.objectStore('meta')
          const get = store.get('localRecording-v1')
          get.onsuccess = () => {
            const draft = JSON.parse(get.result)
            if (!draft.textHash || draft.next !== 1) return tx.abort()
            delete draft.textHash
            store.put(JSON.stringify(draft), 'localRecording-v1')
          }
          tx.oncomplete = () => {
            req.result.close()
            resolve()
          }
          tx.onabort = () => reject(Error('Missing draft'))
        }
      }),
  )
  // An unrelated dictionary edit preserves the completed first sentence.
  await button(p, 'Voice and saved audio').tap()
  await dictionary(p)
  await add(p, 'unused', 'no effect')
  await p.addInitScript(() => {
    if (sessionStorage.getItem('heldOnce')) return
    sessionStorage.setItem('heldOnce', 'yes')
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data, ...args: unknown[]) {
      if (data.lines?.[0] === 'The test continues.') return
      Reflect.apply(send, this, [data, ...args])
    }
  })
  await p.reload()
  await expect(p.locator('.prep')).toHaveAttribute('title', /Sentence 2 of 3/)
  expect(await p.evaluate(() => (window as VoiceProbe).jobs)).not.toContain('MRI begins.')
  await button(p, 'Voice and saved audio').tap()
  await dictionary(p)
  await add(p, 'MRI', 'M R I')
  await p.reload()
  await expect.poll(() => p.evaluate(() => (window as VoiceProbe).jobs[0])).toBe('M R I begins.')
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', {
    timeout: 90000,
  })
  const [saved] = await tracks(p)
  expect(saved.starts).toHaveLength(3)
  expect(saved.starts[1]).toBeGreaterThan(0)
  expect(saved.starts[2]).toBeGreaterThan(saved.starts[1])
})
