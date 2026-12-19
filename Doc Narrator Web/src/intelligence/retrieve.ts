import type { RecordInfo } from '../data/store'

const stop = new Set(
  'a an and are as at be by can did do does for from had has have he her here how i in into is it its me my of on or our she should so some tell than that the their them there they this to us was were what when where which who why will with would you your'.split(
    ' ',
  ),
)
function terms(s: string) {
  return (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter((w) => !stop.has(w))
    .map((w) => (w.length > 4 ? w.replace(/(ing|ed|s)$/, '') : w))
}
export function retrieve(doc: RecordInfo, query: string, limit = 5) {
  const docs = doc.parts.map((p) => terms(p.text))
  const counts = new Map<string, number>()
  const q = new Set(terms(query))
  for (const words of docs) for (const w of new Set(words)) counts.set(w, (counts.get(w) || 0) + 1)
  const ranks = docs.map((words, i) => {
    let score = 0
    for (const w of new Set(words)) {
      const n = counts.get(w)!
      score += q.size ? (q.has(w) ? Math.log(1 + (docs.length + 0.5) / (n + 0.5)) : 0) : Math.log(1 + n)
    }
    return { i, score: score / (1 + words.length * 0.045) + (q.size ? 0 : i === 0 ? 0.55 : 0) }
  })
  return ranks
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((r) => r.i)
}
