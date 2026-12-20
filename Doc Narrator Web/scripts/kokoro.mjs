import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
export const home = join(homedir(), 'Library/Application Support/Doc Narrator Web')
const venv = join(home, 'kokoro')
const python = join(venv, 'bin/python')
const script = fileURLToPath(new URL('./kokoro-worker.py', import.meta.url))
const profile = fileURLToPath(new URL('./kokoro.sb', import.meta.url))
const weights = join(homedir(), 'Models/Kokoro-82M-bf16')
export function available() {
  return (
    process.platform === 'darwin' &&
    process.arch === 'arm64' &&
    [script, profile, python, '/usr/bin/sandbox-exec', join(weights, 'kokoro-v1_0.safetensors')].every(
      (p) => existsSync(p),
    )
  )
}
export function runKokoro(language) {
  const pyroot = dirname(dirname(realpathSync(python)))
  const setup = mkdtempSync(join(home, 'engine-'))
  const child = spawn(
    '/usr/bin/sandbox-exec',
    [
      ...[
        'config.json',
        'kokoro-v1_0.safetensors',
        ...['af_heart', 'am_michael', 'bf_emma', 'bm_george'].map((v) => 'voices/' + v + '.safetensors'),
      ].flatMap((name, i) => ['-D', 'FILE' + i + '=' + realpathSync(join(weights, name))]),
      '-D',
      'WEIGHTS=' + weights,
      '-D',
      'MODEL_CACHE=' + join(homedir(), 'Models/hf-hub/models--mlx-community--Kokoro-82M-bf16'),
      '-D',
      'PYTHON=' + pyroot,
      '-D',
      'VENV=' + venv,
      '-D',
      'WORKER=' + realpathSync(script),
      '-D',
      'SETUP=' + setup,
      '-f',
      profile,
      python,
      '-I',
      '-B',
      script,
      language,
    ],
    {
      cwd: venv,
      env: { HOME: homedir(), TMPDIR: setup, PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8' },
      stdio: ['pipe', 'ignore', 'ignore', 'pipe'],
    },
  )
  child.stdin.on('error', () => {})
  child.stdio[3].on('error', () => child.kill())
  const guard = spawn('/usr/bin/caffeinate', ['-i', '-w', String(child.pid)], { stdio: 'ignore' })
  guard.on('error', () => {})
  child.once('close', () => {
    guard.kill()
    rmSync(setup, { force: true, recursive: true })
  })
  return child
}
