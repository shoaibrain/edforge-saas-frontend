/**
 * /academics/classrooms/:sectionId for a family: the classroom a parent's child
 * or the student is enrolled in, its teacher and room, and its stream. A
 * classroom none of them is in shows nothing of it, and while the stream is off
 * the address stays closed to families as before.
 */

import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { MessageSquare } from 'lucide-react'
import { ClassStream } from '@edforge/academics/class-stream'
import type { RoleContext } from '@edforge/api-client'
import { useRecipients } from '@edforge/api-client/hooks'
import { featureSwitchesQuery, useFeatureSwitches } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { useDockPlace } from '@edforge/config/dock-place'
import { MobilePageFrame, PageHero, StreamError, StreamLoading, StreamNoAccess, useConversationDevice, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useParentChildren } from '../../hooks/useParentChildren'
import { useStudentIdentity } from '../../hooks/useStudentIdentity'
import type { StudentSection } from '../../hooks/useStudentSections'
import { apiGet } from '../../lib/api'
import { retryUnlessRoleRefused, roleRequest } from '../../lib/portal-role'
import { StudentHomework } from './StudentHomework'
import { useShell } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'

export default function FamilyClassroomPage() {
  const { t } = useTranslation('portal')
  const { sectionId = '' } = useParams({ strict: false }) as { sectionId?: string }
  const { view } = useSearch({ strict: false }) as { view?: string }
  const switches = useFeatureSwitches()
  const client = useQueryClient()
  const online = useOnlineStatus()
  const on = switches.isOn('acadClassroomStream')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { activeSchoolYear } = useShell()
  const phone = useIsPhone()
  const desktop = useConversationDevice() === 'desktop'
  const navigate = useNavigate()
  const parent = useParentChildren()
  const student = useStudentIdentity()

  const role: RoleContext = student.studentId ? 'Student' : 'Parent'
  const people: { studentId: string; name?: string }[] = student.studentId
    ? [{ studentId: student.studentId }]
    : parent.children.map((c) => ({ studentId: c.studentId, name: c.firstName }))
  const read = useQueries({
    queries: people.map(({ studentId }) => ({
      queryKey: ['portal-sections', 'list', studentId, role],
      queryFn: () =>
        apiGet<StudentSection[]>(`/academics/students/${studentId}/sections`, { schoolId, ...(activeSchoolYear?.id && { academicYearId: activeSchoolYear.id }) }, roleRequest(role)),
      enabled: on && !!schoolId,
      retry: retryUnlessRoleRefused,
    })),
    combine: (results) => ({
      loading: results.some((r) => r.isLoading),
      failed: results.some((r) => r.isError),
      sections: results.map((r) => r.data ?? []),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  })

  // A parent may write to this class's teacher from here. Offered only when the
  // server lists exactly one teacher of that name for that child.
  const teachers = useRecipients(schoolId, { role: 'Parent', canRead: on && role === 'Parent' })

  const at = read.sections.findIndex((list) => list.some((s) => s.sectionId === sectionId))
  const section = on ? read.sections[at]?.find((s) => s.sectionId === sectionId) : undefined
  const childId = section ? people[at].studentId : undefined
  const named = teachers.rows.filter((r) => r.party.kind === 'staff' && r.about?.studentId === childId && r.name === section?.teacherName)
  const teacher = role === 'Parent' && section && named.length === 1 ? named[0] : undefined
  const write = teacher && {
    label: t('classroom.message', { name: teacher.name }),
    press: () => void navigate({ to: '/messages' as never, search: { view: 'teachers', to: teacher.party.id, about: childId } as never }),
  }
  // On a phone and an iPad the job lives in the dock, with Back to Today.
  useDockPlace(write ? { shape: 'record', kind: 'Section (class)', values: { name: teacher.name }, jobs: { 'Message {name}': { label: write.label, onPress: write.press, style: 'filled' } }, back: { label: t('classroom.today'), href: '/home' } } : null)

  const loading = switches.status === 'loading' || parent.isLoading || student.isLoading || read.loading
  if (loading) {
    return <div className="p-4 lg:p-6"><StreamLoading aside={false} /></div>
  }

  // Unread switches look like the class being off: that is a failed read, not "not your class".
  if (switches.status === 'error') {
    const retry = () => void client.refetchQueries({ queryKey: featureSwitchesQuery().queryKey })
    return <div className="p-4 lg:p-6"><StreamError title={t('classroom.failed')} onRetry={retry} /></div>
  }

  if (!section) {
    // Offline, a class that was never read is unknown, not someone else's.
    const failed = !online || (on && (read.failed || !!parent.error || !!student.error))
    if (failed) {
      const retry = () => {
        read.refetch()
        void parent.refetch()
        void student.refetch()
      }
      return <div className="p-4 lg:p-6"><StreamError title={t('classroom.failed')} onRetry={retry} /></div>
    }
    return (
      <StreamNoAccess
        what={t('classroom.notYours')}
        who={t('classroom.notYoursHint')}
        action={<Link to="/home">{t('classroom.back')}</Link>}
      />
    )
  }

  const toClass = (search: { view?: string }, label: string) => (
    <Link to={`/academics/classrooms/${sectionId}` as never} search={search as never} className="self-start text-phone-subhead font-semibold text-[rgb(var(--tint-ink))]">
      {label}
    </Link>
  )
  if (role === 'Student' && view === 'homework') {
    return <StudentHomework schoolId={schoolId} sections={read.sections[at]} back={toClass({}, section.sectionName || section.courseName)} />
  }

  const childName = people[at]?.name
  const room = section.room || section.roomNumber
  const subtitle = [
    childName ? t('classroom.childClass', { name: childName }) : t('classroom.yourClass'),
    section.teacherName,
    room ? t('classroom.room', { room }) : undefined,
  ].filter(Boolean).join(' · ')

  const name = section.sectionName || section.courseName
  const stream = <ClassStream key={section.sectionId} role={role} schoolId={schoolId} sectionId={section.sectionId} teacher={{ teacherName: section.teacherName, courseName: section.courseName }} reader={{ studentId: people[at].studentId, academicYearId: activeSchoolYear?.id, childName }} />
  const homework = role === 'Student' && toClass({ view: 'homework' }, t('homework.title'))
  // On a phone the class is its own screen under its own name, with the way back to Today.
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={name} back={{ label: t('classroom.today'), onPress: () => void navigate({ to: '/home' }) }}>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{subtitle}</p>
          {homework}
          {stream}
        </div>
      </MobilePageFrame>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-160 flex-col gap-4 p-4 lg:p-6">
      <PageHero variant="page" primary={desktop && write ? { label: write.label, onClick: write.press, icon: <MessageSquare aria-hidden="true" /> } : undefined} title={name} description={subtitle} summary={<p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{subtitle}</p>} className="pb-0 md:pb-0" />
      {homework}
      {stream}
    </div>
  )
}
