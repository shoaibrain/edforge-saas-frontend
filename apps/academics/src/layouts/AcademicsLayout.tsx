/**
 * AcademicsLayout: the root of every /academics route. The Shell draws the
 * whole frame (FS-5..FS-9): the sidebar with Academics' places (Overview,
 * Students, Classes, Exams; lib/persona-places), the dock carrying the same
 * on touch, the one top bar and the one scroll owner (#main-content). This
 * layout draws no chrome of its own; each page names its title and its one
 * action through `components/common/AcademicsPage`.
 *
 * It keeps the active school in step with the Shell's broadcasts, and blocks
 * every Academics route while that school is still in setup.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Settings } from 'lucide-react'
import { Button, EmptyState } from '@edforge/ui'
import { onSchoolChange, getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import { useAcademicsI18n } from '../lib/i18n'
import { useAppStore, useActiveSchoolStatus } from '../stores/app.store'

function SchoolSetupGate() {
  const { t } = useAcademicsI18n()
  return (
    <EmptyState
      size="page"
      className="mx-auto max-w-lg"
      icon={<Settings className="h-6 w-6" aria-hidden="true" />}
      title={t('setupGate.title')}
      description={t('setupGate.body')}
      action={<Button onClick={() => navigateApp('/settings/school')}>{t('setupGate.action')}</Button>}
    />
  )
}

export function AcademicsLayout({ children }: { children: ReactNode }) {
  const schoolStatus = useActiveSchoolStatus()
  const navigate = useNavigate()
  const prevSchoolRef = useRef<string | null>(null)

  // The Shell may have broadcast before this module mounted: read the current context first.
  useEffect(() => {
    const { setActiveSchoolId, setActiveSchoolStatus } = useAppStore.getState()
    const initial = getSchoolContext()
    if (initial.schoolId) {
      setActiveSchoolId(initial.schoolId)
      setActiveSchoolStatus(initial.schoolStatus)
      prevSchoolRef.current = initial.schoolId
    }
    return onSchoolChange(({ schoolId, schoolStatus: status }) => {
      const prevId = prevSchoolRef.current
      prevSchoolRef.current = schoolId
      setActiveSchoolId(schoolId)
      setActiveSchoolStatus(status)
      // A switch of school (not the first read) goes to the module's root, so no record of the last school stays on screen.
      if (prevId && prevId !== schoolId) navigate({ to: '/' })
    })
  }, [navigate])

  if (schoolStatus === 'setup') return <SchoolSetupGate />
  return <>{children}</>
}
