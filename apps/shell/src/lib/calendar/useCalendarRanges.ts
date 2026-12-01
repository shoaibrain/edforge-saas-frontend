/**
 * The calendar's reads for one or more BS months (#717 CK-05, plan §4.5): one
 * query per read, at most four in flight through one gate, keys built with
 * `rangeKey`, and the months either side prefetched so a month switch draws
 * from the cache.
 */
import { useEffect, useMemo } from 'react'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { createRequestGate } from '@edforge/api-client/request-gate'
import { bsRange, type IsoRange } from '@edforge/date-utils'
import { mergeRange, type CalendarSource, type RangeView, type SourceRead, type SourceWords } from './source'
import type { LayerId } from './search'

export const calendarGate = createRequestGate(4)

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

export function useCalendarMonths(
  source: CalendarSource,
  schoolId: string | null,
  months: readonly BsMonth[],
  layers: readonly LayerId[],
  words: Pick<SourceWords, 'closed'>,
) {
  const queryClient = useQueryClient()
  const ranges = useMemo(
    () => months.map((m) => ({ month: m, range: bsRange(m.year, m.month) })).filter((r): r is { month: BsMonth; range: IsoRange } => !!r.range),
    [months],
  )
  const plan = useMemo(
    () => (schoolId ? readsFor(source, schoolId, ranges.map((r) => r.range), layers) : { reads: [], ids: [], perRange: [] as string[][] }),
    [source, schoolId, ranges, layers],
  )
  const results = useQueries({ queries: plan.reads.map(queryOptions) })

  useEffect(() => {
    if (!schoolId || ranges.length === 0) return
    const first = ranges[0].month
    const last = ranges[ranges.length - 1].month
    for (const m of [shiftMonth(first, -1), shiftMonth(last, 1)]) {
      const range = bsRange(m.year, m.month)
      if (!range) continue
      for (const read of source.reads(schoolId, range, layers)) void queryClient.prefetchQuery(queryOptions(read))
    }
  }, [queryClient, source, schoolId, ranges, layers])

  const data: MonthData[] = ranges.map(({ month, range }, i) => {
    const chunks = (plan.perRange[i] ?? []).map((id) => results[plan.ids.indexOf(id)]?.data).filter((c) => c !== undefined)
    return { month, range, ...mergeRange(chunks, range, layers, words) }
  })

  return {
    data,
    isLoading: results.some((r) => r.isPending),
    isError: results.some((r) => r.isError),
    retry: () => results.forEach((r) => r.isError && void r.refetch()),
  }
}
