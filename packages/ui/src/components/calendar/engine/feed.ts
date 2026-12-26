/**
 * The calendar engine's feed contract. Each module registers a feed for the
 * kinds it owns (Academics exams, Finance fee dates, People leave); the engine
 * reads every feed for a range, merges what they give, and answers the views.
 * The engine knows no module: who may see an item and which status words a
 * viewer gets are the feed's answer for that viewer (CL-2, statuses only for
 * whoever acts), so nothing here branches on a module, a kind or a role.
 */
import type { KindRegistry, LayerId } from './kinds'
import { LAYERS } from './kinds'

/** First and last ISO days of a read, inclusive. */
export interface CalendarRange {
  from: string
  to: string
}

/** Who is looking: the feed scopes its items to them. */
export interface CalendarViewer {
  schoolId: string
  /** Every persona the person holds at this school (`personasAt` in @edforge/abac): a teacher may also be a warden. */
  personas: readonly string[]
  staffId?: string
  studentIds?: readonly string[]
}

export type StatusTone = 'warning' | 'danger'

export interface CalendarItem {
  /** Unique across feeds; the engine prefixes nothing, so feeds namespace their own ids. */
  id: string
  kind: string
  title: string
  /** A shorter title a small cell may use; the quick look always shows `title`. */
  short?: string
  /** First ISO day. */
  start: string
  /** Last ISO day, inclusive; absent for one day. */
  end?: string
  /** Minutes from midnight; absent for an all-day item. */
  startMinute?: number
  endMinute?: number
  where?: string
  who?: string
  /** The quick look's sentence. */
  say?: string
  /** The quick look's next step. */
  next?: { label: string; href: string }
  /** A word for whoever acts on it ("4 of 31 still missing"); a word, never a fill (CL-8). */
  status?: { word: string; tone?: StatusTone; /** What has been done about it so far ("Parents were told at 8:10 AM."). */ note?: string }
  /** The viewer is in it: bold title and the layer's dot. */
  mine?: boolean
  /** For a viewer who holds more than one child: whose item it is ("Ethan", "Whole school"). */
  whose?: string
  /** The word under "All day" in a list, where the kind's own word is not the one ("Due"). */
  dayWord?: string
  /** This all-day line stands for another item ("Exams begin"): a tap opens that one, and the layer counts it once. */
  opens?: string
  /** Shown, and left out of the layer's count: a line that only says what happens around the viewer. */
  uncounted?: boolean
  /** Items of one day with the same `key` read as one row in a list ("Winter term exams begin", "31 exams across 17 classes"). */
  fold?: ItemFold
  /** Not added yet: drawn dashed where it would go, while its form is open. */
  draft?: boolean
  /** Set by the organization (many schools): it changes only through Apply to schools. */
  fromOrganization?: boolean
}

export interface ItemFold {
  key: string
  title: string
  where?: string
  who?: string
  /** The item whose quick look the row opens. */
  opens: string
}

export type FeedResult =
  /** `unlisted`: the items show, but the viewer gets no layer to hide them with. */
  | { state: 'ready'; items: readonly CalendarItem[]; unlisted?: boolean }
  /** The viewer may not see this feed: its layer is left out, never drawn empty. */
  | { state: 'hidden' }
  /** It could not be read: its layer is named unavailable, never drawn empty. */
  | { state: 'unavailable'; reason?: string }

export interface CalendarFeed {
  /** "academics.exams". */
  id: string
  /** The kinds this feed may return; an item of any other kind is refused. */
  kinds: readonly string[]
  read(range: CalendarRange, viewer: CalendarViewer, signal?: AbortSignal): Promise<FeedResult>
}

export interface LayerState {
  id: LayerId
  /** Items in the range before find and before the layer is hidden, so a chip's count never moves under the person. */
  count: number
  hidden: boolean
  /** No feed offers the viewer this layer. */
  absent: boolean
  /** A feed for this layer could not be read, even if another answered: `count` is then only part of the layer. */
  unavailable: boolean
}

export interface CalendarRead {
  items: CalendarItem[]
  layers: LayerState[]
  /** Feeds that failed, by id, for the error part. */
  failed: { feed: string; reason?: string }[]
}

export interface ReadOptions {
  /** Layers the viewer turned off (the chips). */
  hidden?: ReadonlySet<LayerId>
  /** Find: matches title, where and who, case-folded. */
  find?: string
  signal?: AbortSignal
}

export interface CalendarEngine {
  register(feed: CalendarFeed): () => void
  feeds(): readonly CalendarFeed[]
  /** Rejects with the signal's reason (an AbortError) once aborted, so a cancelled read never looks like a failed one. */
  read(range: CalendarRange, viewer: CalendarViewer, options?: ReadOptions): Promise<CalendarRead>
}

const fold = (s: string) => s.toLocaleLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')

export function matchesFind(item: CalendarItem, find: string): boolean {
  const q = fold(find.trim())
  if (!q) return true
  return fold([item.title, item.short, item.where, item.who].filter(Boolean).join(' ')).includes(q)
}

/** By day, all-day items first in each, then by time and title, so every view orders the same. */
export function compareItems(a: CalendarItem, b: CalendarItem): number {
  return (
    a.start.localeCompare(b.start) ||
    Number(a.startMinute !== undefined) - Number(b.startMinute !== undefined) ||
    (a.startMinute ?? 0) - (b.startMinute ?? 0) ||
    a.title.localeCompare(b.title) ||
    a.id.localeCompare(b.id)
  )
}

/** An item touches the range when its days overlap it. */
export function inRange(item: CalendarItem, range: CalendarRange): boolean {
  return item.start <= range.to && (item.end ?? item.start) >= range.from
}

export function createCalendarEngine(kinds: KindRegistry): CalendarEngine {
  const feeds = new Map<string, CalendarFeed>()
  return {
    register(feed) {
      if (feeds.has(feed.id)) throw new Error(`Calendar feed "${feed.id}" is already registered`)
      for (const k of feed.kinds) if (!kinds.layerOf(k)) throw new Error(`Calendar feed "${feed.id}" names unknown kind "${k}"`)
      feeds.set(feed.id, feed)
      return () => {
        if (feeds.get(feed.id) === feed) feeds.delete(feed.id)
      }
    },
    feeds: () => [...feeds.values()],
    async read(range, viewer, options = {}) {
      options.signal?.throwIfAborted()
      const list = [...feeds.values()]
      const results = await Promise.all(
        list.map((feed) =>
          feed.read(range, viewer, options.signal).catch((error: unknown): FeedResult => ({
            state: 'unavailable',
            reason: error instanceof Error ? error.message : undefined,
          })),
        ),
      )
      options.signal?.throwIfAborted()
      const hidden = options.hidden ?? new Set<LayerId>()
      const find = options.find ?? ''
      const seen = new Set<string>()
      const found: CalendarItem[] = []
      const answered = new Set<LayerId>()
      const broken = new Set<LayerId>()
      const count = new Map<LayerId, number>()
      const failed: CalendarRead['failed'] = []
      list.forEach((feed, i) => {
        const result = results[i]!
        const layers = new Set(feed.kinds.map((k) => kinds.layerOf(k)!))
        if (result.state === 'hidden') return
        if (result.state === 'unavailable') {
          for (const l of layers) broken.add(l)
          failed.push({ feed: feed.id, ...(result.reason && { reason: result.reason }) })
          return
        }
        if (!result.unlisted) for (const l of layers) answered.add(l)
        for (const item of result.items) {
          if (!feed.kinds.includes(item.kind)) continue
          if (seen.has(item.id) || !inRange(item, range)) continue
          seen.add(item.id)
          if (item.opens === undefined && !item.uncounted) {
            const layer = kinds.layerOf(item.kind)!
            count.set(layer, (count.get(layer) ?? 0) + 1)
          }
          if (matchesFind(item, find)) found.push(item)
        }
      })
      return {
        items: found.filter((item) => !hidden.has(kinds.layerOf(item.kind)!)).sort(compareItems),
        layers: LAYERS.map((l) => ({
          id: l.id,
          count: count.get(l.id) ?? 0,
          hidden: hidden.has(l.id),
          absent: !answered.has(l.id) && !broken.has(l.id),
          unavailable: broken.has(l.id),
        })),
        failed,
      }
    },
  }
}
