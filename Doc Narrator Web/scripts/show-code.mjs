import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function read(port) {
  return new Promise((resolve) => {
    const socket = connect(join(tmpdir(), 'doc-narrator-' + port + '.sock'))
    let data = ''
    socket.setTimeout(1000, () => socket.destroy())
    socket.on('data', (chunk) => (data += chunk))
    socket.on('error', () => resolve(''))
    socket.on('close', () => resolve(/^[0-9]{8}$/.test(data) ? data : ''))
  })
}

const code = (await read(4186)) || (await read(4185))
if (code) console.log('Enter this code in Doc Narrator on your phone for Prepare on Mac: ' + code)
else console.log('Start Install on iPhone.command on this Mac first.')
