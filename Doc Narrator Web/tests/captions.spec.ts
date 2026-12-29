import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { ready, button } from './steps'
import { transcript } from '../src/audio/captions'
import type { RecordInfo } from '../src/data/store'

test('offline export linked to actual recording and browser WebVTT parser', async ({ page: p }) => {
  await ready(p)
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Play now').tap()
  await button(p, 'Pause').tap()
  const first = await p.locator('.sentence').first().innerText()
  await button(p, 'Voice and saved audio').tap()
  await p.locator('summary').filter({ hasText: 'Export transcript' }).first().tap()
  for (const label of ['Text · TXT', 'SRT', 'VTT']) {
    const pending = p.waitForEvent('download')
    await button(p, label).first().tap()
    const file = await pending
    expect(file.suggestedFilename()).toMatch(new RegExp('\\.' + label.slice(-3).toLowerCase() + '$'))
    const text = await readFile(await file.path(), 'utf8')
    expect(text).toContain(first.trim())
    if (label === 'SRT') expect(text).toMatch(/^1\n00:00:00,000 --> /)
    if (label === 'VTT') {
      const parsed = await p.evaluate(
        (vtt) =>
          new Promise<string[]>((resolve, reject) => {
            const media = document.createElement('video'),
              track = document.createElement('track')
            track.onload = () => resolve(Array.from(track.track.cues || [], (c) => (c as VTTCue).text))
            track.onerror = () => reject(Error('VTT parser failed'))
            track.src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))
            media.append(track)
            document.body.append(media)
            track.track.mode = 'hidden'
          }),
        text,
      )
      expect(parsed.length).toBeGreaterThan(2)
      expect(parsed[0]).toBe(first.trim())
    }
  }
})
test('zero-duration skips, escaping, hour rollover and invalid timing', async () => {
  const doc = { parts: [{ text: 'omit' }, { text: 'A < B --> C & D' }] } as RecordInfo
  const track = { starts: [0, 0], duration: 3600.123 }
  expect(await transcript(doc, track, false, 'vtt').text()).toBe(
    'WEBVTT\n\n1\n00:00:00.000 --> 01:00:00.123\nA &lt; B --&gt; C &amp; D\n\n',
  )
  expect(() => transcript(doc, { ...track, starts: [1, 0] }, false, 'txt')).toThrow()
})

test('a new Word recording exports matching cues offline after reload', async ({ page: p }) => {
  test.skip(process.platform !== 'darwin', 'Uses macOS textutil')
  const { execFileSync } = await import('node:child_process')
  const { nav } = await import('./steps')
  await ready(p)
  await nav(p, 'Offline models')
  await button(p, 'Install Kokoro 82M').tap()
  await expect(p.locator('.check').first()).toBeVisible({ timeout: 90000 })
  await button(p, 'Close').tap()
  await p.context().setOffline(true)
  await p.reload()
  await button(p, 'Add document').tap()
  const input = 'Birds fly south. The river is still. Snow returns tomorrow.'
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'Lake.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: execFileSync(
        '/usr/bin/textutil',
        ['-convert', 'docx', '-stdin', '-stdout', '-format', 'txt'],
        { input },
      ),
    })
  await button(p, 'Prepare audio').tap()
  await p.getByRole('dialog').getByRole('button', { name: 'Prepare audio', exact: true }).tap()
  await expect(p.locator('.voice-btn')).toContainText('Saved audio', { timeout: 90000 })
  await p.reload()
  await button(p, 'Audio options').tap()
  await p.locator('summary').filter({ hasText: 'Export transcript' }).tap()
  const dl = p.waitForEvent('download')
  await button(p, 'SRT').tap()
  const srt = await readFile(await (await dl).path(), 'utf8')
  const cues = srt
    .trim()
    .split('\n\n')
    .map((c) => c.split('\n'))
  expect(cues.map((c) => c[2]).join(' ')).toBe(input)
  expect(cues[1][1].split(' --> ')[0]).toBe(cues[0][1].split(' --> ')[1])
})
