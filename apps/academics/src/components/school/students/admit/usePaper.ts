import { useEffect, useMemo } from 'react'
import { PAPER, brandFromSchool } from '@edforge/ui'
import { useSchoolProfile } from '../../../../hooks/useSchool'

/** The chosen photo as a URL the card can show, freed when it changes. */
export function usePhotoUrl(file: File | undefined): string | null {
  const url = useMemo(() => (file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url])
  return url
}

export function useSchoolBrand(schoolId: string) {
  const school = useSchoolProfile(schoolId)
  return useMemo(() => (school.data ? brandFromSchool({ name: school.data.name, logoUrl: school.data.logoUrl, branding: school.data.branding }, PAPER.ink) : null), [school.data])
}
