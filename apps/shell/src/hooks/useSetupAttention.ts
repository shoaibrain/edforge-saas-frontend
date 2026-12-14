import { useQuery } from '@tanstack/react-query'
import { getSetupAttention, type SetupAttention } from '../services/setup-attention.service'
import { attentionKeys } from '../lib/scheduling/keys'

/** The school's setup problems; read again each time a screen shows them, so a fix drops off on return. */
export function useSetupAttention(schoolId: string | null | undefined, enabled = true) {
  return useQuery<SetupAttention | null, Error>({
    queryKey: attentionKeys.school(schoolId ?? ''),
    queryFn: () => getSetupAttention(schoolId!),
    enabled: enabled && !!schoolId,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  })
}
