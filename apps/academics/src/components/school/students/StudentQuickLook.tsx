/**
 * The student quick look beside the roster (?sel=<id>): who the child is,
 * whether they have a login and whether the record is a test record, a
 * one-line re-admission or duplicate note with a merge preview, the family
 * (primary guardian with call and message, the other guardians as stacked
 * avatars linking to the profile's Family tab, linked siblings) and this year.
 * A student who left can be re-enrolled from here; one still here can be
 * moved to another school of the account or marked a no-show.
 * Esc closes it and returns focus to the row.
 */
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { AlertTriangle, ChevronRight, MessageSquare, MoreHorizontal, Phone, X } from 'lucide-react'
import { cn, Avatar } from '@edforge/ui'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { useStudent } from '../../../hooks/useStudents'
import { backendPending } from '../../../lib/backend-pending'
import { longDate } from '../../../lib/school-date'
import { LOW_ATTENDANCE_THRESHOLD, ageOn, attendanceBand, callablePhone, guardianStack, guardianToShow, primaryGuardian, statusGroup, type DuplicateMatch } from '../../../lib/school/students'
import type { StudentWave1 } from '../../../types/wave1'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { LoginState } from '../../students/profile/ProfileHeader'
import { ICON_BUTTON } from '../classrooms/styles'
import { gradeName } from '../curriculum/labels'
import type { ClassroomRef } from './useStudentsData'
import { StudentStatusBadge } from './StudentStatusBadge'
import { useActiveSchoolId } from '../../../stores/app.store'

type Translate = (key: string, values?: Record<string, unknown>) => string

export type StudentAction = 'change_grade' | 'transfer_out' | 'withdraw'

const BUTTON = 'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const OUTLINE = cn(BUTTON, 'border border-[rgb(var(--border-primary)/0.5)] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')
const GHOST = cn(BUTTON, 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]')

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{title}</h3>
        <span className="flex-1" />
        {aside}
      </div>
      {children}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-[rgb(var(--text-secondary))]">{label}</span>
      <b className="text-right font-semibold text-[rgb(var(--text-primary))]">{children}</b>
    </div>
  )
}

export function StudentQuickLook({
  student,
  t,
  today,
  calendarSystem,
  rate,
  showRate = true,
  classrooms,
  duplicate,
  siblings,
  otherNumber,
  canEdit,
  onAction,
  onMerge,
  onGiveLogin,
  onTestRecord,
  onReEnroll,
  onMove,
  onClose,
}: {
  student: StudentResponseDto
  t: Translate
  today: string
  calendarSystem: string
  rate: number | undefined
  /** False for a reader without `attendance:view`: no attendance line. */
  showRate?: boolean
  classrooms: readonly ClassroomRef[] | undefined
  duplicate: DuplicateMatch | undefined
  siblings: readonly StudentResponseDto[]
  otherNumber: string | null
  canEdit: boolean
  onAction: (action: StudentAction) => void
  /** Opens the merge preview with the record this one may duplicate. */
  onMerge?: () => void
  onGiveLogin?: (student: StudentResponseDto) => void
  /** Marks the record as a test record, or counts it again. */
  onTestRecord?: (student: StudentWave1) => void
  /** Opens the re-enroll dialog; given only for a student who left. */
  onReEnroll?: () => void
  /** Moves the student to another school of the account, or marks them a no-show; given only to a role that can edit enrollments. */
  onMove?: (kind: 'transfer' | 'no_show') => void
  onClose: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [student.studentId])
  const full = useStudent({ studentId: student.studentId, schoolId: useActiveSchoolId() ?? undefined })
  const person: StudentWave1 = full.data ?? student
  const giveLogin = onGiveLogin && person.hasLogin === false ? () => onGiveLogin(person) : undefined
  const testRecord = onTestRecord ? () => onTestRecord(person) : undefined
  const primary = primaryGuardian(person)
  const stack = guardianStack(person)
  const total = (person.guardians ?? []).length
  const guardians = (person.guardians ?? []) as NonNullable<StudentWave1['guardians']>
  const shown = guardianToShow(guardians)
  const own = callablePhone(shown)
  const backup = own ? undefined : guardians.find((g) => g !== shown && callablePhone(g))
  const phone = own || callablePhone(backup)
  const caller = backup ?? shown
  const name = student.fullName || `${student.firstName} ${student.lastName}`
  const age = ageOn(student.dateOfBirth, today)
  const group = statusGroup(student.status)
  const band = attendanceBand(rate)
  const params = { studentId: student.studentId }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.stopPropagation()
    onClose()
  }
  const gender = student.gender ? t(`school.students.gender.${student.gender}`) : null

  return (
    <aside
      id="student-quick-look"
      aria-labelledby="student-quick-look-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3.5 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <Avatar personKind="student" personId={student.studentId} name={name} size="md" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="student-quick-look-name" ref={heading} tabIndex={-1} className="text-lg font-bold text-[rgb(var(--text-primary))] !outline-none">
            {name}
          </h2>
          <span className="truncate text-sm text-[rgb(var(--text-tertiary))]">
            {[student.studentNumber, gender, age === null ? null : t('school.students.ql.age', { count: age })].filter(Boolean).join(' · ')}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{gradeName(student.currentGradeLevel, t)}</span>
            <StudentStatusBadge group={group} t={t} />
            <LoginState hasLogin={person.hasLogin} label={(key) => t(`school.students.login.${key}`)} />
            {person.isTestRecord && (
              <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">
                {t('school.students.testRecord.badge')}
              </span>
            )}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label={t('school.students.ql.close')} className={ICON_BUTTON}>
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      {duplicate && (
        <div className="mx-5 mt-3 flex items-center gap-2 rounded-full bg-[rgb(var(--state-warning-bg))] px-3 py-1.5 text-xs text-[rgb(var(--state-warning-fg))]" role="note">
          <AlertTriangle className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">
            <b>{duplicate.readmitted ? t('school.students.ql.readmitted') : t('school.students.ql.duplicate')}</b> {otherNumber ? t('school.students.ql.matches', { id: otherNumber }) : ''}
          </span>
          {onMerge && (
            <button type="button" className="font-bold underline-offset-2 hover:underline" onClick={onMerge}>
              {t('school.students.ql.previewMerge')}
            </button>
          )}
        </div>
      )}

      <Block
        title={t('school.students.ql.family')}
        aside={
          total > 0 ? (
            <Link
              to="/students/$studentId"
              params={params}
              search={{ tab: 'family' }}
              aria-label={t('school.students.ql.allGuardians', { count: total })}
              className="inline-flex h-8 items-center rounded-full bg-[rgb(var(--background-primary))] pl-1 pr-2 text-xs text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              <span className="flex -space-x-2" aria-hidden="true">
                {stack.shown.map((g, i) => (
                  <Avatar key={`${g.firstName}-${i}`} decorative personKind="user" name={`${g.firstName} ${g.lastName}`} size="xs" className="text-2xs ring-2 ring-[rgb(var(--background-secondary))]" />
                ))}
              </span>
              <b className="ml-2 font-semibold text-[rgb(var(--text-primary))]">{t('school.students.ql.guardianCount', { count: total })}</b>
              <ChevronRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : undefined
        }
      >
        {shown ? (
          <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--background-primary))] p-3">
            <Avatar decorative personKind="user" name={`${shown.firstName} ${shown.lastName}`} size="md" className="text-sm" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm">
                <b className="font-semibold text-[rgb(var(--text-primary))]">{shown.firstName} {shown.lastName}</b>{' '}
                <span className="text-xs text-[rgb(var(--text-tertiary))]">{relationship(shown.relationship, t)}</span>
              </span>
              {(full.isLoading || phone || !shown.contactRestricted) && (
                <span className={cn('text-sm tabular-nums', phone ? 'text-[rgb(var(--text-secondary))]' : 'text-xs font-semibold text-[rgb(var(--state-warning-fg))]')}>
                  {full.isLoading ? '…' : backup && phone ? t('school.students.ql.phoneVia', { phone, name: `${backup.firstName} ${backup.lastName}`, relationship: relationship(backup.relationship, t) }) : phone || t('school.students.ql.noPhone')}
                </span>
              )}
              <span className="mt-1 flex flex-wrap gap-1.5">
                {shown === primary && <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('school.students.ql.primaryEmergency')}</span>}
                {shown.canPickup !== false && <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">{t('school.students.ql.pickup')}</span>}
                <GuardianContactMarker guardian={shown} />
                {backup && phone && <GuardianContactMarker guardian={backup} />}
              </span>
            </div>
            <div className="flex gap-1">
              {phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={t('school.students.ql.call', { name: `${caller?.firstName ?? ''} ${caller?.lastName ?? ''}` })} className={ICON_BUTTON}>
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              {!shown.contactRestricted && (
                <button
                  type="button"
                  aria-label={t('school.students.ql.message', { name: `${shown.firstName} ${shown.lastName}` })}
                  className={ICON_BUTTON}
                  onClick={() => backendPending(t('school.students.ql.messageTitle'), ['POST /messages · classroom teachers, guardians of absent students'], { everyClick: true })}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm font-semibold text-[rgb(var(--state-warning-fg))]">{t('school.students.ql.noGuardian')}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="min-w-0 flex-1 text-[rgb(var(--text-tertiary))]">
            {siblings.length > 0 ? t('school.students.ql.siblings', { names: siblings.map((s) => `${s.firstName} (${gradeName(s.currentGradeLevel, t)})`).join(', ') }) : t('school.students.ql.noSiblings')}
          </span>
          <Link to="/students/$studentId" params={params} search={{ tab: 'family' }} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">
            {t('school.students.ql.openFamily')}
          </Link>
        </div>
      </Block>

      <Block title={t('school.students.ql.thisYear')}>
        {showRate && (
          <Line label={t('school.students.col.attendance')}>
            {rate === undefined ? '—' : `${Math.round(rate)}%`}
            {band !== 'none' && <span className="ml-1.5 text-xs font-medium text-[rgb(var(--text-tertiary))]">{t(`school.students.band.${band}`, { pct: LOW_ATTENDANCE_THRESHOLD })}</span>}
          </Line>
        )}
        <Line label={t('school.students.col.classrooms')}>
          {classrooms === undefined ? '…' : classrooms.length === 0 ? t('school.students.noClassroom') : classrooms.map((c) => c.title).join(', ')}
        </Line>
        {student.enrollmentDate && <Line label={t('school.students.ql.enrolled')}>{longDate(student.enrollmentDate, calendarSystem)}</Line>}
        <Line label={t('school.students.ql.reportingId')}>{student.emisStudentId || <span className="font-medium text-[rgb(var(--text-tertiary))]">{t('school.students.ql.notIssued')}</span>}</Line>
      </Block>

      <div className="flex items-center gap-2 px-5 py-4">
        <Link to="/students/$studentId" params={params} search={{ tab: undefined }} className={OUTLINE}>
          {t('school.students.ql.openProfile')}
        </Link>
        {canEdit && (
          <Link to="/students/$studentId" params={params} search={{ tab: 'profile' }} className={GHOST}>
            {t('school.students.ql.edit')}
          </Link>
        )}
        {onReEnroll && (
          <button type="button" onClick={onReEnroll} className={GHOST}>
            {t('school.students.reEnroll.action')}
          </button>
        )}
        <span className="flex-1" />
        {((group !== 'left' && (canEdit || giveLogin || onMove)) || testRecord) && (
          <Menu as="div" className="relative">
            <MenuButton aria-label={t('school.students.ql.more', { name })} className={ICON_BUTTON}>
              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
            </MenuButton>
            <MenuItems anchor="top end" className="z-50 flex min-w-48 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-secondary))] p-1.5 shadow-lg ring-1 ring-[rgb(var(--border-primary)/0.3)] focus:outline-none">
              {group !== 'left' && giveLogin && (
                <MenuItem>
                  <button type="button" onClick={giveLogin} className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                    {t('school.students.login.action')}
                  </button>
                </MenuItem>
              )}
              {testRecord && (
                <MenuItem>
                  <button type="button" onClick={testRecord} className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]">
                    {t(person.isTestRecord ? 'school.students.testRecord.unmark' : 'school.students.testRecord.mark')}
                  </button>
                </MenuItem>
              )}
              {group !== 'left' && canEdit && (['change_grade', 'transfer_out', 'withdraw'] as const).map((a) => (
                <MenuItem key={a}>
                  <button
                    type="button"
                    onClick={() => onAction(a)}
                    className={cn(
                      'flex h-9 items-center rounded-lg px-2.5 text-left text-sm data-[focus]:bg-[rgb(var(--background-tertiary))]',
                      a === 'withdraw' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]',
                    )}
                  >
                    {t(`school.students.action.${a}`)}
                  </button>
                </MenuItem>
              ))}
              {group !== 'left' && onMove && (['transfer', 'no_show'] as const).map((kind) => (
                <MenuItem key={kind}>
                  <button
                    type="button"
                    onClick={() => onMove(kind)}
                    className="flex h-9 items-center rounded-lg px-2.5 text-left text-sm text-[rgb(var(--text-primary))] data-[focus]:bg-[rgb(var(--background-tertiary))]"
                  >
                    {t(`school.students.move.action.${kind}`)}
                  </button>
                </MenuItem>
              ))}
            </MenuItems>
          </Menu>
        )}
      </div>
    </aside>
  )
}

function relationship(r: string, t: Translate): string {
  const label = t(`school.students.relationship.${r}`)
  return label === `school.students.relationship.${r}` ? r : label
}
