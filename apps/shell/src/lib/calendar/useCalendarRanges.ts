/**
 * The calendar's reads for one or more BS months (#717 CK-05, plan §4.5): one
 * query per read, at most four in flight through one gate, keys built with
 * `rangeKey`, and the months either side prefetched so a month switch draws
 * from the cache (unless the caller has no way to step a month). The Year view reads its whole BS year at once (one ledger
 * read, plan §4.5); Day reads that same year ledger for "School day 170 of 274".
 */
import { useEffect, useMemo } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { createRequestGate } from '@edforge/api-client/request-gate'
import { bsRange, type IsoRange, type SchoolMonths } from '@edforge/date-utils'
import { mergeRange, type CalendarSource, type RangeView, type SourceChunk, type SourceRead, type SourceWords } from './source'
import type { LayerId } from './search'

const calendarGate = createRequestGate(4)

export interface BsMonth {
  year: number
  month: number
}

export function shiftMonth({ year, month }: BsMonth, by: number): BsMonth {
  const index = year * 12 + month - 1 + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export interface MonthData extends RangeView {
  month: BsMonth
  range: IsoRange
}

function readsFor(source: CalendarSource, schoolId: string, ranges: readonly IsoRange[], layers: readonly LayerId[]) {
  const byKey = new Map<string, SourceRead>()
  const perRange = ranges.map((range) =>
    source.reads(schoolId, range, layers).map((read) => {
      const id = JSON.stringify(read.key)
      if (!byKey.has(id)) byKey.set(id, read)
      return id
    }),
  )
  return { reads: [...byKey.values()], ids: [...byKey.keys()], perRange }
}

function queryOptions(read: SourceRead) {
  return {
    queryKey: read.key,
    queryFn: ({ signal }: { signal?: AbortSignal }) => calendarGate(() => read.fetch(signal), signal),
    staleTime: read.staleTime,
    refetchOnWindowFocus: false,
  }
}

function useRangeViews(
  source: CalendarSource,
  schoolId: string | null,
  ranges: readonly IsoRange[],
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
) {
  const plan = useMemo(
    () => (schoolId ? readsFor(source, schoolId, ranges, layers) : { reads: [], ids: [], perRange: [] as string[][] }),
    [source, schoolId, ranges, layers],
  )
  const results = useQueries({ queries: plan.reads.map(queryOptions) })
  const views: RangeView[] = ranges.map((range, i) => {
    const chunks = (plan.perRange[i] ?? []).map((id) => results[plan.ids.indexOf(id)]?.data).filter((c) => c !== undefined)
    return mergeRange(chunks, range, layers, words)
  })
  return {
    views,
    isLoading: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    retry: () => results.forEach((r) => r.isError && void r.refetch()),
  }
}

export interface YearData extends RangeView {
  year: number
  range: IsoRange
}

/** One BS year's reads, each over the whole year (Year view, plan §4.5). */
export function useCalendarYear(
  source: CalendarSource,
  schoolId: string | null,
  year: number | null,
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
  rangeOf: SchoolMonths['range'] = bsRange,
) {
  const range = useMemo(() => (year == null ? null : rangeOf(year)), [year, rangeOf])
  const ranges = useMemo(() => (range ? [range] : []), [range])
  const { views, ...state } = useRangeViews(source, schoolId, ranges, layers, words)
  const data: YearData | undefined = range && views[0] && year != null ? { year, range, ...views[0] } : undefined
  return { data, ...state }
}

/** The year's days ledger alone, shared with the Year view's cache; off without the closures layer. */
export function useYearLedger(source: CalendarSource, schoolId: string | null, year: number | null, enabled: boolean, rangeOf: SchoolMonths['range'] = bsRange) {
  const range = year == null ? null : rangeOf(year)
  const read = schoolId && range ? source.ledger(schoolId, range) : null
  const query = useQuery({
    ...(read ? queryOptions(read) : { queryKey: ['calendar', 'ledger', 'none'], queryFn: async () => ({}) as SourceChunk }),
    enabled: enabled && !!read,
  })
  return enabled && read ? query.data : undefined
}

export function useCalendarMonths(
  source: CalendarSource,
  schoolId: string | null,
  months: readonly BsMonth[],
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
  { prefetchNeighbours = true, rangeOf = bsRange }: { prefetchNeighbours?: boolean; rangeOf?: SchoolMonths['range'] } = {},
) {
  const queryClient = useQueryClient()
  const ranges = useMemo(
    () => months.map((m) => ({ month: m, range: rangeOf(m.year, m.month) })).filter((r): r is { month: BsMonth; range: IsoRange } => !!r.range),
    [months, rangeOf],
  )
  const isoRanges = useMemo(() => ranges.map((r) => r.range), [ranges])
  const { views, ...state } = useRangeViews(source, schoolId, isoRanges, layers, words)

  useEffect(() => {
    if (!prefetchNeighbours || !schoolId || ranges.length === 0) return
    const first = ranges[0].month
    const last = ranges[ranges.length - 1].month
    for (const m of [shiftMonth(first, -1), shiftMonth(last, 1)]) {
      const range = rangeOf(m.year, m.month)
      if (!range) continue
      for (const read of source.reads(schoolId, range, layers)) void queryClient.prefetchQuery(queryOptions(read))
    }
  }, [prefetchNeighbours, queryClient, source, schoolId, ranges, layers, rangeOf])

  const data: MonthData[] = ranges.map(({ month, range }, i) => ({ month, range, ...views[i] }))

  return { data, ...state }
}

/** One arbitrary range's reads, merged (family Today's next seven days). */
export function useCalendarRange(
  source: CalendarSource,
  schoolId: string | null,
  range: IsoRange | null,
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
) {
  const ranges = useMemo(() => (range ? [range] : []), [range])
  const { views, ...state } = useRangeViews(source, schoolId, ranges, layers, words)
  return { data: views[0] as RangeView | undefined, ...state }
}
