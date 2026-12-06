/**
 * Old school links (`/settings/organization/schools/$schoolId?tab=…`, SS14):
 * the school page has no tabs any more; each area is its own page working on
 * the header's school. This route switches the header to `$schoolId` and goes
 * to the page that replaced the tab. A school the person can't read gets the
 * not-found state, never a silent switch to some other school.
 */
import { useEffect } from 'react'
import { toast } from 'sonner'
import { Navigate, useParams, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert } from '@edforge/ui'
import { useShell } from '@/lib/shell-context'
import { SettingsFrame } from '@/components/settings/SettingsShared'

/** The page that replaced each old tab. */
export const TAB_PAGES: Record<string, string> = {
  config: '/settings/school/about',
  'academic-setup': '/academics/setup/year',
  attendance: '/settings/school/attendance',
  structure: '/academics/setup/rooms',
  'grade-levels': '/academics/setup/grades',
}

export function schoolPageFor(tab: string | undefined): string {
  return (tab && TAB_PAGES[tab]) || '/settings/school'
}

export default function SchoolLegacyLink() {
  const { t } = useTranslation('settings')
  const { schoolId } = useParams({ strict: false }) as { schoolId: string }
  const { tab } = useSearch({ strict: false }) as { tab?: string }
  // The shell renders pages only once the school list has loaded, so it is complete here.
  const { availableSchools, activeSchoolId, setActiveSchool } = useShell()
  const readable = availableSchools.some((s) => s.id === schoolId)

  useEffect(() => {
    if (!readable || activeSchoolId === schoolId) return
    setActiveSchool(schoolId)
    const school = availableSchools.find((s) => s.id === schoolId)
    toast(t('schoolPages.switched', { name: school?.name ?? '' }), { id: 'school-switched' })
  }, [readable, activeSchoolId, schoolId, setActiveSchool, availableSchools, t])

  if (!readable) {
    return (
      <SettingsFrame title={t('schoolPages.title')} width="narrow">
        <InlineAlert variant="warning">{t('schoolPages.notFound')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (activeSchoolId !== schoolId) return null
  if (tab === 'audit-log') return <Navigate to="/settings/audit" search={{ school: schoolId } as never} replace />
  return <Navigate to={schoolPageFor(tab) as never} replace />
}
