import { useStudentAccountsInfinite, type StudentAccountListParams } from '@edforge/finance-services'

/**
 * The accounts list, ordered by the server across the whole school. When the
 * server can't total the bills it answers an `owed` order with no rows, so
 * the list is then read unordered and no column says it is sorted.
 */
export function useAccountsList(schoolId: string, params: Omit<StudentAccountListParams, 'limit' | 'cursor'>) {
  const asked = useStudentAccountsInfinite(schoolId, params)
  const unordered = params.sort === 'owed' && asked.partial && asked.items.length === 0
  const { sort: _sort, ...rest } = params
  const plain = useStudentAccountsInfinite(unordered ? schoolId : '', rest)
  return { ...(unordered ? plain : asked), ordered: !unordered }
}
