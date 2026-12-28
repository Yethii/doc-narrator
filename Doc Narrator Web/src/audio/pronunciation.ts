export type Pronunciation = { term: string; spoken: string }
export const dictionaryKey = 'pronunciations-v1'
export const maxEntries = 250
export const maxTerm = 80
export const maxSpoken = 160

export function clean(value: string) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ')
}

export function readDictionary(): Pronunciation[] {
  try {
    const raw = JSON.parse(localStorage.getItem(dictionaryKey) || '[]')
    if (!Array.isArray(raw)) return []
    const entries = new Map<string, string>()
    for (const row of raw.slice(0, maxEntries)) {
      if (typeof row?.term !== 'string' || typeof row.spoken !== 'string') continue
      const term = clean(row.term),
        spoken = clean(row.spoken)
      if (term && spoken && term.length <= maxTerm && spoken.length <= maxSpoken)
        entries.set(term, spoken)
    }
    return Array.from(entries, ([term, spoken]) => ({ term, spoken }))
  } catch {
    return []
  }
}

// Match the longest literal at each position, exactly once. Unicode boundaries
// keep short acronyms out of larger words, identifiers and accented names.
export function pronunciationFor(entries: Pronunciation[]) {
  if (!entries.length) return (line: string) => line
  const literals = new Map(entries.map(({ term, spoken }) => [term, spoken]))
  const alternatives = [...literals.keys()]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&').replaceAll(' ', '\\s+'))
  const word = '[\\p{L}\\p{M}\\p{N}_]'
  const pattern = new RegExp('(?<!' + word + ')(?:' + alternatives.join('|') + ')(?!' + word + ')', 'gu')
  return (line: string) => line.normalize('NFC').replace(pattern, (match) => literals.get(clean(match))!)
}
