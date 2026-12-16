/**
 * The student on a phone (/students/$studentId, #1271 redesign): who the
 * student is, the two ways to reach the family, then one card per area, each
 * closing with a link to its full page: the family as a household tree,
 * attendance as a figure and the last weeks day by day, fees owed, and marks
 * per subject against the class. The record's own screens stay listed last.
 * The page's main task rides the dock: take a payment with billing access,
 * otherwise mark attendance in the student's classroom.
 *
 * Reads beyond the profile: the student's marked days and the attendance
 * trend the student list uses, the year's published result cards by
 * enrollment, the family and its students, the school's days, and with
 * billing:view the student's account and open invoices.
 */
import type { ReactNode } from 'react'
import { Check, CreditCard, MessageSquare, Phone } from 'lucide-react'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { Avatar, GroupedList, ListRow, MobilePageFrame, MoreMenu, type MoreMenuItem } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { usePermission, useResourcePermissions } from '@edforge/abac'
import { useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { navigateApp } from '@edforge/config/school-context-channel'
import { useNavigate } from '@tanstack/react-router'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useStudentFamily } from '../../../../hooks/useFamily'
import { relationshipLabel } from '../../../../lib/school/studentRecord'
import { gradeName } from '../../../school/curriculum/labels'
import { usePush, type StudentSearch } from '../../../school/students/phone/push'
import { useRecordGlance } from '../useRecordGlance'
import { AttendanceSection } from '../sections/AttendanceSection'
import { FamilySection } from '../sections/FamilySection'
import { FeesSection } from '../sections/FeesSection'
import { MarksSection } from '../sections/MarksSection'

export interface PhoneStudentProps {
  student: StudentProfileResponseDto
  /** The family the record was opened from: the back goes there. */
  fromFamily?: string
  /** The profile's own actions, through the page's existing dialogs. */
  more: MoreMenuItem[]
}

export function PhoneStudent({ student, fromFamily, more }: PhoneStudentProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const push = usePush()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || ''
  const canBill = useResourcePermissions('billing').view
  const canMark = !!usePermission('create', 'attendance')
  const settings = useSchoolSettings()
  const { today, format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.${key}`, o)

  const family = useStudentFamily(student.studentId, schoolId)
  const fam = family.data?.family ?? null
  const glance = useRecordGlance(student)

  const guardian = (student.guardians ?? []).find((g) => !!g.phone && !g.contactRestricted) ?? (student.guardians ?? []).find((g) => !!g.phone)
  const tab = (to: StudentSearch['tab']) => push({ to: '/students/$studentId', params: { studentId: student.studentId }, search: { tab: to, ...(fromFamily ? { family: fromFamily } : {}) } })
  const back =
    fromFamily && fam?.id === fromFamily
      ? { label: fam.name, ...push({ to: '/students', search: { tab: 'families', family: fromFamily } }) }
      : { label: k('back'), ...push({ to: '/students', search: {} }) }
  const pay = `/finance/payments/record?studentId=${encodeURIComponent(student.studentId)}`
  const line = [
    gradeName(student.currentGradeLevel, t),
    student.studentNumber ? t('studentsModule.phone.number', { number: student.studentNumber }) : '',
    student.emisStudentId ? k('emis', { id: student.emisStudentId }) : '',
  ]
    .filter(Boolean)
    .join(' · ')

  const classrooms = student.classrooms ?? []
  const home = glance.home as (typeof classrooms)[number] & { classroomId?: string; sectionId?: string } | null
  const homeId = home?.sectionId ?? home?.classroomId
  const since = student.currentEnrollment?.enrollmentDate

  const primaryAction = canBill
    ? { label: k('takePayment'), icon: CreditCard, onPress: () => navigateApp(pay) }
    : canMark && homeId
      ? { label: k('page.markAttendance'), icon: Check, onPress: () => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: homeId }, search: { tab: 'progress', mode: 'attendance' } } as never) }
      : undefined

  return (
    <MobilePageFrame
      title={student.fullName}
      subtitle={line}
      leading={<Avatar decorative name={student.fullName} src={personPicture('student', student.studentId)} size="xl" className="ring-0" />}
      chrome="pushed"
      back={back}
      trailing={more.length ? <MoreMenu label={k('more')} items={more} /> : undefined}
      primaryAction={primaryAction}
    >
      {guardian?.phone && (
        <nav aria-label={k('actions')} className="grid grid-cols-2 gap-3">
          <ActionTile href={`tel:${guardian.phone}`} icon={<Phone className="h-6 w-6" aria-hidden="true" />} label={k('call', { who: relationshipLabel(guardian.relationship, t).toLowerCase() })} />
          <ActionTile href={`sms:${guardian.phone}`} icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />} label={k('page.message')} />
        </nav>
      )}

      <FamilySection
        student={student}
        family={fam}
        siblings={family.data?.siblings ?? []}
        families={fam ? push({ to: '/students', search: { tab: 'families', family: fam.id } }) : undefined}
        guardians={tab('family')}
      />
      <AttendanceSection glance={glance} />
      {canBill && settings && <FeesSection studentId={student.studentId} settings={settings} today={today} />}
      <MarksSection card={glance.report} firstName={student.firstName || student.fullName} results={tab('results')} />

      <GroupedList header={k('records')}>
        <ListRow title={k('classes')} value={classrooms.length ? k('classCount', { count: classrooms.length, value: formatNumber(classrooms.length) }) : undefined} {...tab('classes')} />
        <ListRow title={k('profile')} {...tab('profile')} />
        {fam && <ListRow title={k('guardians')} value={formatNumber((student.guardians ?? []).length)} {...tab('family')} />}
        <ListRow title={k('enrollment')} value={since ? k('since', { date: format(since, 'medium') }) : undefined} {...tab('enrollment')} />
        <ListRow title={k('documents')} {...tab('documents')} />
      </GroupedList>
    </MobilePageFrame>
  )
}

function ActionTile({ icon, label, href }: { icon: ReactNode; label: string; href: string }) {
  return (
    <a
      href={href}
      className="flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-[rgb(var(--background-secondary))] px-2 py-3 text-center text-base font-semibold text-[rgb(var(--tint))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
    >
      {icon}
      <span className="leading-tight">{label}</span>
    </a>
  )
}
