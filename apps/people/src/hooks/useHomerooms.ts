/** The signed-in teacher's homeroom classes. Undefined until known, and where the school doesn't say. */
import { useContext } from 'react'
import { ABACContext } from '@edforge/abac'
import { useClassTeachers, useOwnAccount } from '@edforge/api-client/hooks'

export function useHomerooms(schoolId: string, enabled: boolean) {
  const account = useOwnAccount(useContext(ABACContext)?.user?.id, { canRead: enabled })
  const staffId = account.data?.staffId
  const read = useClassTeachers(schoolId, { staffId }, { canRead: enabled && !!staffId })
  return enabled ? read.data?.items.find((i) => i.staffId === staffId)?.sections : undefined
}
