import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import { schoolProfileKey } from '@edforge/api-client/school-reads'
import { brandFromSchool, monogramOf, type SchoolBrandSource } from '@edforge/ui'

type SchoolProfile = SchoolBrandSource & { name: string; branding?: { formalName?: string; tagline?: string } }

/** The school as its papers name and colour it; `brand` is null until the profile is read. */
export function useBrand(schoolId: string) {
  const { data, isError, refetch } = useQuery({
    queryKey: schoolProfileKey(schoolId),
    queryFn: () => apiGet<SchoolProfile>(`/schools/${schoolId}`),
    staleTime: 5 * 60 * 1000,
  })
  const brand = useMemo(() => {
    if (!data) return null
    const brand = brandFromSchool(data, '')
    return {
      name: data.branding?.formalName ?? data.name,
      brand: {
        ...brand,
        monogram: monogramOf(brand),
        accent: brand.accent?.toLowerCase() === brand.color.toLowerCase() ? undefined : brand.accent,
      },
    }
  }, [data])
  return { brand, failed: isError && !data, retry: () => void refetch() }
}
