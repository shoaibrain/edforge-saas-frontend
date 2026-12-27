/** How words match: exactly first, and only when nothing does, nearly. */
import type { SearchHit } from './types'

/** Lower case, no accents: "ecole" finds "École". */
function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
}

const wordsOf = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/**
 * 0 is no match. Best is a title that starts with the query, then one with a
 * whole word of it, then one whose words start with its words ("stu acc" finds
 * "Student accounts"), then, from three letters, the query anywhere in it
 * ("eth" finds "Bethany").
 */
function titleScore(query: string, title: string): number {
  const asked = wordsOf(query)
  if (asked.length === 0) return 0
  const words = wordsOf(title)
  if (asked.every((a) => words.some((w) => w.startsWith(a)))) {
    if (words.join(' ').startsWith(asked.join(' '))) return 5
    return words.includes(asked[0]) ? 4 : 3
  }
  const whole = asked.join(' ')
  return whole.length >= 3 && words.join(' ').includes(whole) ? 2 : 0
}

function score(query: string, hit: SearchHit): number {
  const title = titleScore(query, hit.title)
  if (title) return title
  const asked = wordsOf(query)
  const rest = [hit.title, hit.detail ?? '', ...(hit.words ?? [])].flatMap(wordsOf)
  return asked.length > 0 && asked.every((a) => rest.some((w) => w.startsWith(a))) ? 1 : 0
}

/** Letters to change, add, drop or swap to turn one word into the other; stops counting past `max`. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    if (Math.min(...row) > max) return max + 1
    before = last
    last = row
  }
  return last[b.length]
}

/** One slip in a word of four letters or more, two from eight. A shorter word has to be right. */
function nearly(asked: string, word: string): boolean {
  if (asked.length < 4) return asked === word
  return word.startsWith(asked) || slips(asked, word, asked.length >= 8 ? 2 : 1) <= (asked.length >= 8 ? 2 : 1)
}

/** 2 when every word nearly matches, 1 when the last one (a family name) does. */
function nearScore(query: string, title: string): number {
  const asked = wordsOf(query)
  const words = wordsOf(title)
  if (asked.length === 0) return 0
  if (asked.every((a) => words.some((w) => nearly(a, w)))) return 2
  return asked.length > 1 && words.some((w) => nearly(asked[asked.length - 1], w)) ? 1 : 0
}

const best = (hits: readonly SearchHit[], of: (hit: SearchHit) => number) =>
  hits
    .map((hit) => ({ hit, score: of(hit) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)

/** The hits a query matches, best first; ties keep the order they came in. */
export function matches(query: string, hits: readonly SearchHit[]): SearchHit[] {
  return best(hits, (hit) => score(query, hit)).map((x) => x.hit)
}

/**
 * The hits a query nearly matches, best first, for when nothing matches. The
 * first is one to offer by name; a shared family name alone says too little
 * to guess from.
 */
export function nearMisses(query: string, hits: readonly SearchHit[]): SearchHit[] {
  const near = best(hits, (hit) => nearScore(query, hit.title))
  return near[0]?.score === 2 ? near.map((x) => x.hit) : []
}

/**
 * The server matches letters as typed, so a slip finds nobody there. When it
 * found nothing, ask it once more with this and keep the near misses of what
 * comes back: the first letters of the longest word ("clair
 * grene" asks for "cla"). Null when the query is too short to loosen.
 */
export function looser(query: string): string | null {
  const longest = wordsOf(query).reduce((a, b) => (b.length > a.length ? b : a), '')
  return longest.length < 4 || /\d/.test(longest) ? null : longest.slice(0, Math.max(3, Math.floor(longest.length / 2)))
}
