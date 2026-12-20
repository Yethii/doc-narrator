import { connect } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'

function read(port) {
  return new Promise((resolve) => {
    const socket = connect(
      join(homedir(), 'Library/Application Support/Doc Narrator Web', 'pair-' + port + '.sock'),
    )
    let data = ''
    socket.setTimeout(1000, () => socket.destroy())
    socket.on('data', (chunk) => (data += chunk))
    socket.on('error', () => resolve(''))
    socket.on('close', () => resolve(/^[0-9]{8}$/.test(data) ? data : ''))
  })
}

const code = process.argv[2]
  ? await read(Number(process.argv[2]))
  : (await read(4186)) || (await read(4185))
if (code)
  console.log('Pair Doc Narrator once on this device. This code expires in five minutes. ' + code)
else console.log('Start Install on iPhone.command on this Mac first.')
