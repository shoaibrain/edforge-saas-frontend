/**
 * The School profile's shared hooks: the branding read (only for people who
 * may view it), and landing on a section from an old About, Attendance or
 * Branding link (`#identity`, `#attendance`).
 */
import { useEffect } from 'react'
import { useLocation } from '@tanstack/react-router'
import { usePermission } from '@edforge/abac'
import { useSchoolBranding } from '@edforge/identity-services'

/** The page's sections, as URL hashes: old links to About, Attendance and Branding land on theirs. */
export const PROFILE_SECTIONS = ['identity', 'contact', 'documents', 'signature', 'day', 'attendance'] as const

export type ProfileSection = (typeof PROFILE_SECTIONS)[number]

export function useSchoolBrandingIfAllowed(schoolId: string) {
  const canView = usePermission('view', 'branding', schoolId)
  return { canView, branding: useSchoolBranding(canView ? schoolId : undefined) }
}

/** An old About, Attendance or Branding link lands on its section once the page has drawn it. */
export function useScrollToSection(ready: boolean) {
  const hash = useLocation({ select: (l) => l.hash })
  useEffect(() => {
    if (!ready || !hash) return
    const frame = requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [ready, hash])
}
