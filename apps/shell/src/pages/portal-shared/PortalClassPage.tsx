/**
 * One classroom as the family sees it: the classroom the student is enrolled
 * in, its teacher and room, and its stream. A classroom the student is not in
 * shows nothing of it.
 */

import { Link, Navigate, useParams } from '@tanstack/react-router'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { PageHero, StreamError, StreamLoading, StreamNoAccess } from '@edforge/ui'
import { useShell } from '../../lib/shell-context'
import { useStudentSections } from '../../hooks/useStudentSections'
import { PortalClassStream } from './PortalClassStream'

export function PortalClassPage({ studentId, schoolId, childName, home }: { studentId: string; schoolId: string; childName?: string; home: '/parent-portal' | '/student-portal' }) {
  const { t } = useTranslation('portal')
  const { sectionId = '' } = useParams({ strict: false }) as { sectionId?: string }
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadClassroomStream')
  const { activeSchoolYear } = useShell()
  const sections = useStudentSections(studentId, schoolId, { academicYearId: activeSchoolYear?.id })

  if (!on && switches.status !== 'loading') return <Navigate to={home} replace />
  if (switches.status === 'loading' || sections.isLoading) return <div className="p-4 lg:p-6"><StreamLoading aside={false} /></div>
  if (sections.isError) {
    return <div className="p-4 lg:p-6"><StreamError title={t('classroom.failed')} onRetry={() => void sections.refetch()} /></div>
  }

  const section = sections.data?.find((s) => s.sectionId === sectionId)
  if (!section) {
    return (
      <StreamNoAccess
        what={t('classroom.notYours')}
        who={t('classroom.notYoursHint')}
        action={<Link to={home}>{t('classroom.back')}</Link>}
      />
    )
  }

  const subtitle = [
    childName ? t('classroom.childClass', { name: childName }) : t('classroom.yourClass'),
    section.teacherName,
    section.room || section.roomNumber ? t('classroom.room', { room: section.room || section.roomNumber }) : undefined,
  ].filter(Boolean).join(' · ')

  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-4 lg:p-6">
      <PageHero variant="page" title={section.sectionName || section.courseName} description={subtitle} className="pb-0 md:pb-0" />
      <PortalClassStream key={section.sectionId} schoolId={schoolId} sectionId={section.sectionId} teacher={{ teacherName: section.teacherName, courseName: section.courseName }} />
    </div>
  )
}
