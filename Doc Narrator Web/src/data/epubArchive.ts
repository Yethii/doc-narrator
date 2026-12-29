// EPUB uses single-disk ZIP with stored or raw DEFLATE entries. Index the directory once
// and open only files referenced by the book. Never trust a declared uncompressed size.
const MiB = 1024 * 1024
const utf8 = new TextDecoder('utf-8', { fatal: true })
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid or unsupported EPUB archive.')
}

function safePath(path: string) {
  return (
    path.length <= 1024 &&
    !/[\\:\x00-\x1f]/.test(path) &&
    path.split('/').every((part) => part && part !== '.' && part !== '..')
  )
}

// Resolve a publication-relative IRI without giving the browser a URL to load.
export function bookPath(base: string, href: string) {
  const raw = href.trim().split(/[?#]/, 1)[0]
  check(raw && raw.length <= 4096)
  const path = base.split('/').slice(0, -1)
  for (const token of raw.split('/')) {
    const part = decodeURIComponent(token)
    check(part && !/[\\/:\x00-\x1f]/.test(part))
    if (part === '..') check(path.pop())
    else if (part !== '.') path.push(part)
  }
  const result = path.join('/')
  check(safePath(result))
  return result
}

export async function epubArchive(file: Blob) {
  check(file.size >= 22 && file.size <= 64 * MiB)
  const bytes = new Uint8Array(await file.arrayBuffer())
  const view = new DataView(bytes.buffer)
  const u16 = (i: number) => view.getUint16(i, true)
  const u32 = (i: number) => view.getUint32(i, true)
  let end = bytes.length - 22
  while (end >= 0 && bytes.length - end <= 65535 + 22 && u32(end) !== 0x06054b50) end--
  check(end >= 0 && u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)
  const count = u16(end + 10),
    directory = u32(end + 16)
  check(!u32(end + 4) && u16(end + 8) === count && count <= 4096 && directory + u32(end + 12) === end)
  const entries = new Map<
    string,
    { start: number; size: number; length: number; crc: number; method: number }
  >()
  let cursor = directory
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= end && u32(cursor) === 0x02014b50)
    const local = u32(cursor + 42),
      flags = u16(cursor + 8),
      method = u16(cursor + 10)
    const size = u32(cursor + 20),
      length = u32(cursor + 24),
      nameSize = u16(cursor + 28)
    check(!(flags & 0x41) && !u16(cursor + 34) && nameSize <= 4096)
    check(
      local + 30 <= directory &&
        u32(local) === 0x04034b50 &&
        u16(local + 6) === flags &&
        u16(local + 8) === method &&
        u16(local + 26) === nameSize,
    )
    // Bit 3 moves sizes and CRC to a trailing data descriptor. Otherwise the
    // local and central headers must agree before any decompression starts.
    const crc = u32(cursor + 16)
    if (!(flags & 8))
      check(u32(local + 14) === crc && u32(local + 18) === size && u32(local + 22) === length)
    const name = utf8.decode(bytes.subarray(cursor + 46, cursor + 46 + nameSize))
    check(
      safePath(name.replace(/\/$/, '')) &&
        !entries.has(name) &&
        name === utf8.decode(bytes.subarray(local + 30, local + 30 + nameSize)),
    )
    const start = local + 30 + nameSize + u16(local + 28)
    check(start + size <= directory)
    entries.set(name, { start, size, length, method, crc })
    cursor += 46 + nameSize + u16(cursor + 30) + u16(cursor + 32)
  }
  check(cursor === end)

  let remaining = 16 * MiB
  async function read(name: string, limit = MiB) {
    const entry = entries.get(name)
    check(entry && entry.length <= limit && entry.size <= limit + 65536)
    const { start, size, length, method, crc } = entry
    remaining -= length
    check(remaining >= 0)
    let data = bytes.subarray(start, start + size)
    if (method === 8) {
      // A decoder may expand an entire input chunk before exposing its output.
      // Limit the input chunk too, including when the directory understates the size.
      let cursor = start
      const compressed = new ReadableStream<Uint8Array<ArrayBuffer>>({
        pull(controller) {
          if (cursor === start + size) return controller.close()
          const end = Math.min(cursor + 4096, start + size)
          controller.enqueue(bytes.subarray(cursor, end))
          cursor = end
        },
      })
      const reader = compressed.pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      data = new Uint8Array(length)
      let offset = 0
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          check(offset + value.length <= length)
          data.set(value, offset)
          offset += value.length
        }
        check(offset === length)
      } finally {
        await reader.cancel().catch(() => {})
      }
    } else check(method === 0 && size === length)
    let hash = -1
    for (const byte of data) hash = (hash >>> 8) ^ crcTable[(hash ^ byte) & 255]
    check(~hash >>> 0 === crc)
    return utf8.decode(data)
  }
  return { read, has: (name: string) => entries.has(name) }
}
