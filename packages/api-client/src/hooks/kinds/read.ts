/**
 * What every kind's hooks share: one read that says plainly which state it is
 * in, and one write that refreshes the reads it touches.
 */
import { useCallback, useMemo } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey, type UseMutationResult } from '@tanstack/react-query'
import { readApiError, retryTransient } from '../../errors'
import { keepRowsWhileSearching } from '../../keep-while-searching'
import { useReadPastEmpty } from '../../read-past-empty'
import { featureSwitchesKey, featureSwitchesQuery, switchIsOn, switchUnread, type FeatureKey } from '../../features'
import type { RoleContext } from '../../index'

export type Id = string | null | undefined

export const FRESH_MS = 60 * 1000
export const SLOW_MS = 5 * 60 * 1000

/**
 * - `loading`: asked, no answer yet (or waiting for an id or the school's switches)
 * - `ready`: `data` is there; `stale` when the last refresh failed
 * - `off`: the school does not use this, or the server doesn't have it yet
 * - `refused`: this person may not see it
 * - `missing`: the record is not there
 * - `failed`: no answer and nothing older to show
 */
export type ReadState = 'loading' | 'ready' | 'off' | 'refused' | 'missing' | 'failed'

export interface KindRead<T> {
  state: ReadState
  data: T | undefined
  stale: boolean
  error: unknown
  refetch: () => void
}

export interface Access {
  /** The caller's answer to "may this person see it". False asks nothing. */
  canRead?: boolean
  /** The role the person acts in, for someone who is staff and a parent. */
  role?: RoleContext
}

/** The screen shows its own refusal and failure, so the app-wide notice stays quiet. */
export const metaFor = (role?: RoleContext) => ({ meta: { roleContext: role, gracefulDegradation: true } })
export const asStaff = metaFor('Staff')
export const seg = (id: string) => encodeURIComponent(id)
export const withSchool = (path: string, schoolId: string) => `${path}?schoolId=${encodeURIComponent(schoolId)}`

const retry = retryTransient(2)

function stateOfError(error: unknown, awaitsRelease = false): ReadState {
  const { status, code } = readApiError(error)
  if (code?.endsWith('_DISABLED') || (awaitsRelease && status === 404)) return 'off'
  if (status === 403) return 'refused'
  return status === 404 ? 'missing' : 'failed'
}

interface ReadOptions<T> {
  queryKey: QueryKey
  fetch: () => Promise<T>
  /** The ids and filters the request needs are known. */
  ready: boolean
  /** The school's switch this kind sits behind, or every one of several. */
  feature?: FeatureKey | readonly FeatureKey[]
  canRead?: boolean
  staleTime?: number
  /** The server has this route only from its next release, so a 404 means not yet: a record that is really gone reads `off` too. */
  awaitsRelease?: boolean
}

/** What to show before any request goes out: undefined once the request may go. */
function useGate(feature: ReadOptions<unknown>['feature'], canRead: boolean) {
  const client = useQueryClient()
  const { data, status } = useQuery({ ...featureSwitchesQuery(), enabled: !!feature && canRead })
  let gate: ReadState | undefined
  if (!canRead) gate = 'refused'
  else if (feature && status === 'pending') gate = 'loading'
  else if (feature && status === 'error') gate = 'failed'
  else if (feature && [feature].flat().some((key) => switchUnread(data, key))) gate = 'failed'
  else if (feature && ![feature].flat().every((key) => switchIsOn(data, key))) gate = 'off'
  const askSwitches = useCallback(() => void client.invalidateQueries({ queryKey: featureSwitchesKey() }), [client])
  return { gate, askSwitches }
}

/** A refusal outranks what was read before it; a lost refresh keeps it. */
function stateOf(gate: ReadState | undefined, error: unknown, has: boolean, awaitsRelease?: boolean): ReadState {
  if (gate) return gate
  const failure = error ? stateOfError(error, awaitsRelease) : undefined
  if (failure && failure !== 'failed') return failure
  return has ? 'ready' : (failure ?? 'loading')
}

export function useKindRead<T>({ queryKey, fetch, ready, feature, canRead = true, staleTime = FRESH_MS, awaitsRelease }: ReadOptions<T>): KindRead<T> {
  const { gate, askSwitches } = useGate(feature, canRead)
  const { data, error, refetch } = useQuery({ queryKey, queryFn: fetch, enabled: !gate && ready, staleTime, retry })
  return useMemo(() => {
    const state = stateOf(gate, error, data !== undefined, awaitsRelease)
    const again = gate === 'failed' ? askSwitches : () => void refetch()
    return { state, data: state === 'ready' ? data : undefined, stale: state === 'ready' && !!error, error, refetch: again }
  }, [data, error, refetch, gate, askSwitches, awaitsRelease])
}

/** The shape every list route answers with. */
export interface ListPage<Row> {
  items: Row[]
  hasMore: boolean
  lastEvaluatedKey?: string
  total?: number
  partial?: boolean
}

export interface KindPages<Row> {
  state: ReadState
  rows: Row[]
  /** How many there are in all. Undefined when the route doesn't say; never a count of `rows`. */
  total: number | undefined
  /** The server couldn't read some of them just now, so rows are missing. */
  partial: boolean
  hasMore: boolean
  loadMore: () => void
  loadingMore: boolean
  /** The next page did not come; the rows already read stay. */
  moreFailed: boolean
  stale: boolean
  error: unknown
  refetch: () => void
}

interface PagesOptions<Row> extends Omit<ReadOptions<ListPage<Row>>, 'fetch'> {
  fetch: (cursor: string | undefined) => Promise<ListPage<Row>>
}

export function useKindPages<Row>({ queryKey, fetch, ready, feature, canRead = true, staleTime = FRESH_MS, awaitsRelease }: PagesOptions<Row>): KindPages<Row> {
  const { gate, askSwitches } = useGate(feature, canRead)
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetch(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => (page.hasMore ? page.lastEvaluatedKey : undefined),
    enabled: !gate && ready,
    staleTime,
    retry,
    placeholderData: keepRowsWhileSearching(queryKey),
  })
  const { data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, isPlaceholderData } = query
  const reading = useReadPastEmpty(query)
  return useMemo(() => {
    const read = stateOf(gate, isFetchNextPageError ? null : error, data !== undefined, awaitsRelease)
    const state = read === 'ready' && reading && !data?.pages.some((page) => page.items?.length) ? 'loading' : read
    const pages = state === 'ready' && data ? data.pages : []
    return {
      state,
      rows: pages.flatMap((page) => page.items ?? []),
      total: pages[0]?.total,
      partial: pages.some((page) => page.partial),
      hasMore: state === 'ready' && !isPlaceholderData && hasNextPage,
      loadMore: () => {
        if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
      },
      loadingMore: isFetchingNextPage,
      moreFailed: isFetchNextPageError,
      stale: state === 'ready' && !!error && !isFetchNextPageError,
      error,
      refetch: gate === 'failed' ? askSwitches : () => void refetch(),
    }
  }, [data, error, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError, isPlaceholderData, gate, askSwitches, awaitsRelease, reading])
}

/** Request params without the ones nobody set. */
export function given(params: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== ''))
}

/**
 * A write, then a refresh of every read under `touches`. A refused or lost
 * write refreshes too: the reads may be what was out of date.
 */
export function useKindWrite<Input, Result>(
  write: (input: Input) => Promise<Result>,
  touches: readonly QueryKey[],
  { neverHeld = false }: { neverHeld?: boolean } = {},
): UseMutationResult<Result, unknown, Input> {
  const client = useQueryClient()
  return useMutation<Result, unknown, Input>({
    mutationFn: write,
    // Money is never held to send later: with no internet the write fails now.
    ...(neverHeld && { networkMode: 'always' as const }),
    onSettled: () => {
      for (const queryKey of touches) void client.invalidateQueries({ queryKey })
    },
  })
}
