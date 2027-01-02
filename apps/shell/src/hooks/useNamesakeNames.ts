/**
 * Two accounts can carry one name (a person with two logins). Where two of the
 * names on screen match, each gets its sign-in email beside it. An account the
 * viewer may not read keeps the plain name.
 */

import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { isUserId } from '@edforge/finance-services'
import { getUser } from '@/services/users.service'
import { userKeys } from './useUsers'

type Names = Record<string, string | undefined>

export function useNamesakeNames(names: Names): Names {
  const shared = useMemo(() => {
    const byName = new Map<string, string[]>()
    for (const [id, name] of Object.entries(names)) {
      if (name && isUserId(id)) byName.set(name, [...(byName.get(name) ?? []), id])
    }
    return [...byName.values()].filter((ids) => ids.length > 1).flat().sort()
  }, [names])

  const results = useQueries({
    queries: shared.map((id) => ({
      queryKey: [...userKeys.all, 'sign-in-email', id],
      queryFn: async () => (await getUser(id)).email ?? '',
      staleTime: 10 * 60_000,
      retry: false,
    })),
  })
  const emails = results.map((r) => r.data ?? '').join('|')

  return useMemo(() => {
    if (!emails) return names
    const out = { ...names }
    emails.split('|').forEach((email, i) => {
      if (email) out[shared[i]] = `${names[shared[i]]} (${email})`
    })
    return out
  }, [names, shared, emails])
}
