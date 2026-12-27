import { looser, matches, nearMisses } from './match'
import type { SearchHit } from './types'
import { understand, type Understood } from './understand'

/** At most three rows a group (S-3). */
const GROUP = 3

export interface ServerRows {
  /** What the server found for `about.term`. Its word is final: it also matches a student number or a linked child. */
  matched?: readonly SearchHit[]
  /** What it found for `askAgain`; only the near misses among these are kept. */
  loose?: readonly SearchHit[]
}

export interface Found {
  about: Understood
  /** The rows, at most three of each kind. */
  hits: SearchHit[]
  /** The matching records opened from search before that aren't among `hits`. */
  recent: SearchHit[]
  /** Set when `hits` are near misses and nothing matched: the name for "Did you mean …?". */
  didYouMean: string | null
  /** Nothing matched here or in `matched`: the one text to ask the server once more with. */
  askAgain: string | null
  /** Nothing matched but something this person may not open: a school setting, which only the admin finds. */
  notYours: 'setting' | null
}

/** Three of each kind, each row once. */
function grouped(hits: readonly SearchHit[]): SearchHit[] {
  const seen = new Set<string>()
  const count = new Map<SearchHit['kind'], number>()
  return hits.filter(({ key, kind }) => {
    const n = count.get(kind) ?? 0
    if (seen.has(key) || n === GROUP) return false
    seen.add(key)
    count.set(kind, n + 1)
    return true
  })
}

/** "pay ethan", an invoice number and a class are about records, so places, settings and jobs stay out of them. */
export function find(query: string, { entries, recent, closed = [] }: { entries: readonly SearchHit[]; recent: readonly SearchHit[]; closed?: readonly SearchHit[] }, { matched = [], loose = [] }: ServerRows = {}): Found {
  const about = understand(query)
  const plain = about.kind === 'plain'
  const nothing: Found = { about, hits: [], recent: [], didYouMean: null, askAgain: null, notYours: null }
  if (!about.term) return nothing
  const local = plain ? entries : []
  const hits = grouped([...matched, ...matches(about.term, local)])
  const before = plain ? matches(about.term, recent).filter((r) => !hits.some((h) => h.key === r.key)).slice(0, GROUP) : []
  if (hits.length > 0 || before.length > 0) return { ...nothing, hits, recent: before }
  if (plain && matches(about.term, closed).length > 0) return { ...nothing, notYours: 'setting' }
  const near = about.kind === 'invoice' || about.kind === 'class' ? [] : grouped(nearMisses(about.term, [...loose, ...(plain ? recent : []), ...local]))
  return { ...nothing, hits: near, didYouMean: near[0]?.title ?? null, askAgain: about.kind === 'invoice' || about.kind === 'class' ? null : looser(about.term) }
}
