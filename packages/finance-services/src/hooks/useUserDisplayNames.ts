/**
 * useUserDisplayNames — resolve user ids to display names for finance
 * activity lists. Values that are not user ids (older rows stored a name)
 * pass through unchanged; an id that cannot be resolved stays undefined so
 * the caller can show a neutral fallback.
 */

import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getUserDisplayName } from '../services/user-names.service'

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUserId(value: string | undefined | null): value is string {
  return !!value && USER_ID_RE.test(value)
}

export const userNameKeys = {
  one: (userId: string) => ['identity', 'user-display-name', userId] as const,
}

/** Names for the requested values, and whether any lookup is still in flight. */
export function useUserDisplayNamesState(values: Array<string | undefined | null>): {
  names: Record<string, string | undefined>
  loading: boolean
} {
  const ids = useMemo(
    () => Array.from(new Set(values.filter(isUserId))).sort(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values.join('|')],
  )

  const results = useQueries({
    queries: ids.map((id) => ({
      queryKey: userNameKeys.one(id),
      queryFn: () => getUserDisplayName(id),
      staleTime: 10 * 60_000,
      retry: false,
    })),
  })
  const loading = results.some((r) => r.isLoading)

  const names = useMemo(() => {
    const out: Record<string, string | undefined> = {}
    for (const v of values) {
      if (v && !isUserId(v)) out[v] = v
    }
    ids.forEach((id, i) => {
      out[id] = results[i]?.data ?? undefined
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, results.map((r) => r.data).join('|'), values.join('|')])

  return { names, loading }
}

/** Map of every requested value → the name to show (or undefined when unknown). */
export function useUserDisplayNames(values: Array<string | undefined | null>): Record<string, string | undefined> {
  return useUserDisplayNamesState(values).names
}
