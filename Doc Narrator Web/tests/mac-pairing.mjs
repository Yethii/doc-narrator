// Exercise the same local web build before and after restarting its own host.
// Synthetic text only. No saved media, screen captures, tokens or request logs.
import { webkit } from 'playwright'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { strict as assert } from 'node:assert'

const reserve = createServer()
reserve.listen(0, '127.0.0.1')
await once(reserve, 'listening')
const port = String(reserve.address().port)
await new Promise((resolve) => reserve.close(resolve))
const url = 'http://127.0.0.1:' + port
const browser = await webkit.launch()
let host
async function start() {
  host = spawn(process.execPath, ['scripts/serve.mjs'], {
    env: { ...process.env, PORT: port, NARRATOR_ORIGIN: '' },
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const [head] = await once(host.stdout, 'data')
  assert.ok(String(head).includes(url))
}
async function stop() {
  if (!host || host.exitCode !== null) return
  const closing = once(host, 'close')
  host.kill()
  await closing
}
async function add(page) {
  await page.goto(url)
  await page.getByText('Offline ready', { exact: true }).first().waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'Add document', exact: true }).tap()
  await page.getByRole('button', { name: 'Paste text' }).tap()
  await page.locator('textarea').fill('The ducks crossed the lake. The sun came up.')
  await page.getByRole('button', { name: 'Add to library' }).tap()
  await page.getByRole('button', { name: 'Process on Mac' }).tap()
  await page.getByLabel('Code from Show Mac Code.command').waitFor()
}
try {
  await start()
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const action = (name) => p.getByRole('button', { name, exact: true }).tap()
  await add(p)
  const code = execFileSync(process.execPath, ['scripts/show-code.mjs', port], {
    encoding: 'utf8',
  }).match(/[0-9]{8}/)?.[0]
  if (!code) throw Error('Missing local code')
  await p.getByLabel('Code from Show Mac Code.command').fill(code)
  await action('Prepare on Mac')
  await p.waitForFunction(() => !!localStorage.getItem('macRecording'))
  const other = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  await add(other)
  assert.equal(await other.getByRole('button', { name: 'Prepare on Mac' }).isDisabled(), true)
  await other.close()
  await p
    .getByText('Saved audio', { exact: true })
    .first()
    .waitFor({ state: 'attached', timeout: 60000 })
  await p.waitForFunction(() => !localStorage.getItem('macRecording'))
  await stop()
  await start()
  await p.reload()
  await action('Process on Mac')
  await p.getByText('Paired on this device').waitFor()
  await p.getByLabel('Mac voice').selectOption('am_michael')
  await action('Replace audio on Mac')
  await p
    .locator('.voice-btn')
    .getByText('Michael', { exact: true })
    .waitFor({ state: 'attached', timeout: 60000 })
  await action('Play')
  await p
    .locator('.status-line')
    .getByText(/Sentence 2 of 2/)
    .waitFor()
  await action('Pause')
  await action('Process on Mac')
  await action('Unpair')
  await p.getByLabel('Code from Show Mac Code.command').waitFor()
  console.log(
    'Passed separate browser pairing, host restart, second voice without code, playback and unpair',
  )
} finally {
  await browser.close()
  await stop()
}
