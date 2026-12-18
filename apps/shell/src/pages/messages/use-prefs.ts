/** The person's notification preferences: read once, written whole, shown at once. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RoleContext } from '@edforge/api-client'
import { getMessagePrefs, messagesKeys, saveMessagePrefs, type MessagePrefs } from '@edforge/api-client/school-life'

export function useMessagePrefs(schoolId: string | null, role: RoleContext, enabled: boolean) {
  const queryClient = useQueryClient()
  const key = messagesKeys.prefs(schoolId ?? '', role)
  const query = useQuery({ queryKey: key, queryFn: () => getMessagePrefs(schoolId!, role), enabled: enabled && !!schoolId, staleTime: 60_000, retry: 1 })
  const save = useMutation({
    mutationFn: (next: MessagePrefs) => saveMessagePrefs(schoolId!, next, role),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<MessagePrefs>(key)
      queryClient.setQueryData(key, next)
      return { before }
    },
    onError: (_e, _next, ctx) => queryClient.setQueryData(key, ctx?.before),
    onSuccess: (saved) => queryClient.setQueryData(key, saved),
  })
  return { query, prefs: query.data, save }
}
