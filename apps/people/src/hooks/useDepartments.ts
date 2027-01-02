import { useQuery } from '@tanstack/react-query'
import { apiGet } from '../lib/api'

export interface DepartmentOption {
  id: string
  name: string
  code: string
}

/** The school's active departments, for the assignment and edit dialogs. */
export function useDepartments(schoolId: string | undefined) {
  return useQuery<DepartmentOption[]>({
    queryKey: ['departments', schoolId, 'active-options'],
    queryFn: async () => {
      if (!schoolId) return []
      const response = await apiGet<{ items: Array<{ departmentId: string; name: string; code: string; isActive: boolean }> }>(`/schools/${schoolId}/departments`)
      return (response.items || []).filter((d) => d.isActive).map((d) => ({ id: d.departmentId, name: d.name, code: d.code }))
    },
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
}
