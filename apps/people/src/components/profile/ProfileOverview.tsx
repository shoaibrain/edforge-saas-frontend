/**
 * Profile › Overview (staff-profile screen). Everyone sees the work facts: the
 * work email and the classes taught. Leaders and the person also see the
 * mobile and home, the emergency contact, the leave taken this year by type
 * (never an allowance: the school keeps no leave policy, A9) and the ID card
 * (D-19). A colleague is never told what is left out.
 */
import { shownEmail } from '@edforge/types'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { Presentation } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { GroupedList, ListRow, Quiet } from '@edforge/ui'
import { navigateApp } from '@edforge/config/school-context-channel'
import { classOf, emergencyContactsOf, isTaken, isWaiting, leaveThisYear, leaveTypeKey, maskMobile, teaches, type PersonRow } from '../../lib/people'
import { FactGroup, LockLine, type Fact } from './FactGroup'
import { ProfileIdCard } from './ProfileIdCard'

export function ProfileOverview({ row, full, leave, leaveError, year, today, schoolDays, schoolName }: {
  row: PersonRow
  /** A leader, an organization admin or the person themselves (D-19). */
  full: boolean
  leave?: readonly LeaveRequestResponseDto[]
  leaveError?: boolean
  year: { from: string; to: string }
  today: string
  schoolDays: readonly number[]
  schoolName?: string
}) {
  const { t, i18n } = useTranslation('people')
  const n = (v: string | number) => localDigits(v, i18n.language)
  const s = row.staff
  const first = s.firstName || row.name
  const left = row.today.kind === 'left'
  const email = shownEmail(s.email)
  const mobile = maskMobile(s.phone)
  const address = s.addresses?.[0]
  const home = address ? [address.streetNumberName, address.city].filter(Boolean).join(', ') : ''
  const contacts = emergencyContactsOf(s)
  const lock = <LockLine>{t('profile.private', { name: first })}</LockLine>

  const contact: Fact[] = [
    ...(email ? [{ label: t('staffDir.look.email'), value: <span className="break-all">{email}</span>, link: { label: t('profile.contact.email'), href: `mailto:${email}` } }] : []),
    ...(full && mobile ? [{ label: t('staffDir.look.mobile'), value: <span className="tabular-nums">{n(mobile)}</span>, link: { label: t('profile.phone.call'), href: `tel:${s.phone!.replace(/[^\d+]/g, '')}` } }] : []),
    ...(full && home ? [{ label: t('profile.contact.home'), value: home }] : []),
  ]
  const emergency: Fact[] = full
    ? contacts.map((c) => ({ label: c.relationship || t('profile.contact.emergencyOne'), value: [c.name, maskMobile(c.phone) ?? c.phone].filter(Boolean).map((v) => n(v!)).join(' · ') }))
    : []

  const contactSide = (
    <>
      {contact.length > 0 && <FactGroup header={t('profile.contact.title')} facts={contact} footer={full && contact.length > 1 ? lock : undefined} />}
      {emergency.length > 0 && <FactGroup header={t('profile.contact.emergency')} facts={emergency} footer={lock} />}
    </>
  )
  const right = (
    <>
      <Teaches row={row} />
      {full && !left && <LeaveThisYear leave={leave} error={leaveError} year={year} today={today} schoolDays={schoolDays} />}
      {left && <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{t('profile.leftNote', { name: first })}</p>}
    </>
  )
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6 max-lg:order-2">{contactSide}</div>
        <div className="flex flex-col gap-6 max-lg:order-1">{right}</div>
      </div>
      {full && !left && <ProfileIdCard row={row} schoolName={schoolName} emergency={contacts[0]} />}
    </div>
  )
}

function Teaches({ row }: { row: PersonRow }) {
  const { t, i18n } = useTranslation('people')
  const n = (v: string | number) => localDigits(v, i18n.language)
  const rooms = row.teaching.classrooms
  if (rooms.length === 0) {
    if (!teaches(row.staff.role)) return null
    return (
      <GroupedList header={t('profile.teaches.title')}>
        <ListRow title={<Quiet>{t('profile.teaches.none')}</Quiet>} />
      </GroupedList>
    )
  }
  const seen = new Set<string>()
  return (
    <GroupedList header={t('profile.teaches.title')} footer={t('profile.teaches.foot')}>
      {rooms.map((c) => {
        const name = classOf(c) || c.sectionId
        const key = `${name}:${c.courseName ?? c.courseCode ?? ''}`
        if (seen.has(key)) return null
        seen.add(key)
        const students = c.currentEnrollment ?? c.enrolledCount ?? c.studentCount
        const support = !!c.primaryTeacherId && c.primaryTeacherId !== row.id
        return (
          <ListRow
            key={c.sectionId}
            icon={Presentation}
            title={n(name)}
            subtitle={[c.courseName ?? c.courseCode, support ? t('profile.teaches.support') : undefined, students ? t('profile.teaches.students', { count: students, n: n(students) }) : undefined].filter(Boolean).join(' · ')}
            href={`/academics/classrooms/${c.sectionId}`}
            onPress={() => navigateApp(`/academics/classrooms/${c.sectionId}`)}
          />
        )
      })}
    </GroupedList>
  )
}

function LeaveThisYear({ leave, error, year, today, schoolDays }: { leave?: readonly LeaveRequestResponseDto[]; error?: boolean; year: { from: string; to: string }; today: string; schoolDays: readonly number[] }) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const n = (v: string | number) => localDigits(v, i18n.language)
  const range = (a: string, b: string) => (a === b ? format(a, 'monthDay') : formatRange(a, b, 'monthDay'))
  if (error) {
    return (
      <GroupedList header={t('profile.summary.leaveYear')}>
        <ListRow title={<Quiet>{t('staffDir.look.leaveUnknown')}</Quiet>} />
      </GroupedList>
    )
  }
  if (!leave) return null
  const taken = leaveThisYear(leave, { ...year, today, schoolDays })
  const next = [...leave].filter((l) => l.startDate.slice(0, 10) > today && (isTaken(l.status) || isWaiting(l.status))).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const what = (type: string) => t(leaveTypeKey(type, archetype)).toLowerCase()
  const foot = next
    ? isWaiting(next.status)
      ? t('profile.summary.waiting', { what: what(next.leaveType), dates: range(next.startDate.slice(0, 10), next.endDate.slice(0, 10)) })
      : t('profile.summary.next', { what: what(next.leaveType), dates: range(next.startDate.slice(0, 10), next.endDate.slice(0, 10)) })
    : undefined
  return (
    <GroupedList header={t('profile.summary.leaveYear')} footer={foot}>
      {taken.byType.length === 0 ? (
        <ListRow title={<Quiet>{t('profile.summary.noLeave')}</Quiet>} />
      ) : (
        taken.byType.map((b) => (
          <ListRow
            key={b.type}
            title={t(leaveTypeKey(b.type, archetype))}
            subtitle={b.spans.map((sp) => range(sp.start, sp.end)).join(', ')}
            value={<span className="tabular-nums text-[rgb(var(--text-primary))]">{t('profile.summary.days', { count: b.days, n: n(b.days) })}</span>}
          />
        ))
      )}
    </GroupedList>
  )
}
