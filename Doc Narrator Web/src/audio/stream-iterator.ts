// The phonemizer expands its dictionary at module load using for-await. Some
// iOS workers have ReadableStream.getReader() but no async iterator.
if (!(Symbol.asyncIterator in ReadableStream.prototype)) {
  Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, {
    configurable: true,
    writable: true,
    async *value(this: ReadableStream<Uint8Array>) {
      const reader = this.getReader()
      let finished = false
      try {
        while (true) {
          const chunk = await reader.read()
          if (chunk.done) {
            finished = true
            return
          }
          yield chunk.value
        }
      } finally {
        if (!finished) void reader.cancel().catch(() => {})
        reader.releaseLock()
      }
    },
  })
}
