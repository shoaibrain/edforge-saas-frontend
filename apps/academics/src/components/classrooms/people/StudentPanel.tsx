/**
 * StudentPanel — one student, beside the roster (?student=<id>), so the class
 * stays in view and the next student opens without closing anything.
 *
 * Attendance and marks come from what the People tab already loaded; the
 * guardian and the student's other classrooms load once, on open. Remove ends
 * the student's place in this classroom with today's endpoint, and is not
 * offered without `onRemoved` (a closed classroom). Reason chips stay hidden
 * until the server stores a reason (shoaibrain/edforge#1246).
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Info, Phone, UserMinus, X } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Button, cn, Avatar } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { sectionKeys, useStudentSections } from '../../../hooks/useSections'
import { useStudent } from '../../../hooks/useStudents'
import { useGuardianReach } from '../../../hooks/useGuardianReach'
import { parseApiError, removeStudentFromSection } from '../../../services/academics.service'
import { classroomName, firstName, sparkPoints, type PeopleRow, type PeopleThresholds } from '../../../lib/people-insights'
import { adDate, longDate } from '../../../lib/school-date'
import { GuardianContactMarker } from '../../students/profile/GuardianContactMarker'
import { callablePhone, guardianToShow } from '../../../lib/school/students'
import { Face, GradeChip, Mark, TODAY_BADGE, type Translate } from './PeopleViews'
import { schoolToday } from '@edforge/date-utils'

const ITEMS_SHOWN = 5

function SchoolDay({ iso, calendar }: { iso: string; calendar: string }) {
  const day = iso.slice(0, 10)
  if (!day) return <b className="font-semibold">—</b>
  if (calendar !== 'bikram_sambat') return <b className="font-semibold tabular-nums">{adDate(day)}</b>
  return (
    <b className="font-semibold tabular-nums">
      {longDate(day, calendar)} <span className="font-normal text-[rgb(var(--text-tertiary))]">· {adDate(day)}</span>
    </b>
  )
}

function Block({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-5 py-4', className)}>
      {title && <h4 className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{title}</h4>}
      {children}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="shrink-0 whitespace-nowrap text-[rgb(var(--text-secondary))]">{label}</span>
      <span className="min-w-0 text-right">{children}</span>
    </div>
  )
}

function Placeholder() {
  return <span className="h-4 w-2/3 rounded bg-[rgb(var(--background-tertiary))]" aria-hidden="true" />
}

function AttendanceBlock({ row, thresholds, t }: { row: PeopleRow; thresholds: PeopleThresholds; t: Translate }) {
  const a = row.attendance
  if (!a) return <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.noAttendance')}</p>
  const series = a.series
  return (
    <>
      <div className="flex items-end gap-4">
        <div>
          <div className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{a.rate}%</div>
          <div className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.panel.absentDays', { absent: a.absentDays, total: a.totalDays, count: a.totalDays })}</div>
        </div>
        {series.length > 1 && (
          <svg
            width="200"
            height="48"
            viewBox="0 0 56 18"
            preserveAspectRatio="none"
            role="img"
            aria-label={t('classrooms.people.panel.trendAria', { from: Math.round(series[0]), to: Math.round(series[series.length - 1]) })}
            className="min-w-0 flex-1"
          >
            <polyline
              points={sparkPoints(series)}
              fill="none"
              stroke={row.lowAttendance ? 'rgb(var(--state-warning-fg))' : 'rgb(var(--tint))'}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
      </div>
      {row.lowAttendance && (
        <p className="text-sm font-medium text-[rgb(var(--state-warning-fg))]">{t('classrooms.people.panel.underLine', { pct: thresholds.atRiskPct })}</p>
      )}
    </>
  )
}

function MarksBlock({ row, t }: { row: PeopleRow; t: Translate }) {
  const items = row.markItems.slice(0, ITEMS_SHOWN)
  const more = row.markItems.length - items.length
  return (
    <>
      <div className="flex items-center gap-3">
        <h4 className="text-xs font-semibold text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.marksTitle')}</h4>
        <span className="flex-1" />
        <Mark row={row} t={t} />
      </div>
      {row.mark ? (
        <>
          {items.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-[rgb(var(--text-primary))]">{i.name}</span>
                  <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                    {i.earned}/{i.possible}
                  </b>
                </li>
              ))}
            </ul>
          )}
          {more > 0 && <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.moreItems', { count: more })}</p>}
          <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.policyNote')}</p>
        </>
      ) : (
        <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.noMarks')}</p>
      )}
    </>
  )
}

function FamilyBlock({ studentId, schoolId, t }: { studentId: string; schoolId: string; t: Translate }) {
  const { data, isLoading, isError } = useStudent({ studentId, schoolId })
  const reach = useGuardianReach({ studentId, schoolId })
  const guardian = guardianToShow(data?.guardians)
  if (isLoading) return <Placeholder />
  if (isError) return <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.familyError')}</p>
  if (!guardian) return <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.noGuardian')}</p>
  const name = `${guardian.firstName} ${guardian.lastName}`.trim()
  const may = reach(guardian)
  const phone = may === 'allowed' ? callablePhone(guardian) : undefined
  const relationship = guardian.relationship === 'guardian' ? 'legalGuardian' : guardian.relationship
  return (
    <div className="flex items-center gap-2.5 text-sm">
      <Avatar personKind="student" personId={guardian.guardianId} name={name} size="xs" />
      <span className="min-w-0 flex-1">
        <b className="font-semibold text-[rgb(var(--text-primary))]">{name}</b>{' '}
        <span className="text-[rgb(var(--text-tertiary))]">
          · {t(`relationships.${relationship}`)}
          {guardian.isPrimary ? ` · ${t('classrooms.people.panel.primaryContact')}` : ''}
        </span>
      </span>
      <GuardianContactMarker guardian={may === 'restricted' ? { ...guardian, contactRestricted: true } : guardian} className="shrink-0" />
      {may === 'unchecked' && <span className="shrink-0 text-[rgb(var(--text-secondary))]">{t('studentRecord.askOffice')}</span>}
      {phone && (
        <a
          href={`tel:${phone.replace(/\s+/g, '')}`}
          aria-label={t('classrooms.people.panel.callAria', { name, phone })}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 text-sm font-medium text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
          {t('classrooms.people.panel.call')}
        </a>
      )}
    </div>
  )
}

function OtherClassroomsBlock({ studentId, section, schoolId, t }: { studentId: string; section: SectionResponseDto; schoolId: string; t: Translate }) {
  const { data, isLoading, isError } = useStudentSections({ studentId, schoolId, academicYearId: section.academicYearId ?? '' })
  if (isLoading) return <Placeholder />
  if (isError) return <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.othersError')}</p>
  const others = (data ?? []).filter((s) => s.sectionId !== section.sectionId)
  if (others.length === 0) return <p className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.panel.onlyHere')}</p>
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {others.map((s) => (
        <li key={s.sectionId} className="flex items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-[rgb(var(--text-primary))]">{classroomName(s.courseName, s.sectionName)}</span>
          {s.teacherName && <span className="truncate text-[rgb(var(--text-tertiary))]">{s.teacherName}</span>}
        </li>
      ))}
    </ul>
  )
}

export function StudentPanel({
  row,
  section,
  schoolId,
  thresholds,
  showAttendance,
  onClose,
  onRemoved,
}: {
  row: PeopleRow
  section: SectionResponseDto
  schoolId: string
  thresholds: PeopleThresholds
  showAttendance: boolean
  onClose: () => void
  /** Omitted when the student can't be removed here. */
  onRemoved?: () => void
}) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const confirmRef = useRef<HTMLParagraphElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const removeRef = useRef<HTMLButtonElement>(null)
  const [removing, setRemoving] = useState(false)
  const opened = useRef(false)
  const [busy, setBusy] = useState(false)
  const regional = getSchoolContext().resolvedSettings
  const calendar = regional?.calendarSystem ?? 'gregorian'
  const first = firstName(row.name)
  const today = schoolToday(regional?.timezone)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  // The confirm step opens at the bottom of a panel that scrolls on its own:
  // bring its buttons into view and read its question; Keep returns to Remove.
  useEffect(() => {
    if (removing) {
      opened.current = true
      confirmRef.current?.focus({ preventScroll: true })
      footerRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    } else if (opened.current) {
      removeRef.current?.focus()
    }
  }, [removing])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || busy) return
    e.stopPropagation()
    if (removing) setRemoving(false)
    else onClose()
  }

  const openProfile = () => navigate({ to: `/students/${row.studentId}` })

  const remove = async () => {
    setBusy(true)
    try {
      await removeStudentFromSection(section.sectionId, schoolId, row.studentId)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sectionKeys.roster(section.sectionId) }),
        queryClient.invalidateQueries({ queryKey: sectionKeys.detail(section.sectionId) }),
        queryClient.invalidateQueries({ queryKey: sectionKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: sectionKeys.forStudent(row.studentId, section.academicYearId ?? '') }),
      ])
      toast.success(t('classrooms.people.panel.removed', { name: row.name }))
      onRemoved?.()
    } catch (err) {
      toast.error(t('classrooms.people.panel.removeFailed', { name: row.name, reason: parseApiError(err).message }))
      setBusy(false)
    }
  }

  return (
    <aside
      id="student-panel"
      aria-labelledby="student-panel-name"
      onKeyDown={onKeyDown}
      className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:max-h-[calc(100vh-var(--shell-topbar-h,4rem)-3rem)] xl:overflow-y-auto"
    >
      <div className="flex items-start gap-3.5 border-b border-[rgb(var(--border-secondary))] px-5 pb-4 pt-5">
        <Face row={row} size="xl" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 id="student-panel-name" ref={headingRef} tabIndex={-1} className="text-lg font-bold text-[rgb(var(--text-primary))] !outline-none">
            {row.name}
          </h3>
          <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{row.number}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <GradeChip grade={row.grade} t={t} />
            {row.inCourseGrades === false && (
              <span className="inline-flex h-6 items-center rounded-md bg-[rgb(var(--state-warning-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-warning-fg))]">
                {t('classrooms.people.panel.notInCourseGrades')}
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('classrooms.people.panel.close')}
          className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <Block title={showAttendance ? t('classrooms.people.panel.attendanceTitle') : undefined}>
        {showAttendance && (
          <>
            <AttendanceBlock row={row} thresholds={thresholds} t={t} />
            <Line label={t('classrooms.people.panel.today')}>
              <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', TODAY_BADGE[row.today])}>
                {t(`classrooms.people.today.${row.today}`)}
              </span>
            </Line>
          </>
        )}
        <Line label={t('classrooms.people.panel.joined')}>
          <SchoolDay iso={row.enrolledAt} calendar={calendar} />
        </Line>
      </Block>

      <Block>
        <MarksBlock row={row} t={t} />
      </Block>

      <Block title={t('classrooms.people.panel.familyTitle')}>
        <FamilyBlock studentId={row.studentId} schoolId={schoolId} t={t} />
      </Block>

      <Block title={t('classrooms.people.panel.othersTitle')}>
        <OtherClassroomsBlock studentId={row.studentId} section={section} schoolId={schoolId} t={t} />
      </Block>

      {removing && onRemoved ? (
        <>
          <div role="group" aria-labelledby="student-panel-remove" className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--state-danger-bg)/0.35)] px-5 py-4">
            <p id="student-panel-remove" ref={confirmRef} tabIndex={-1} className="font-semibold text-[rgb(var(--text-primary))] !outline-none">
              {t('classrooms.people.panel.removeTitle', { name: first })}
            </p>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {t('classrooms.people.panel.leavingSchool')}{' '}
              <button type="button" onClick={openProfile} className="font-semibold text-[rgb(var(--action-secondary-fg))] underline-offset-2 hover:underline">
                {t('classrooms.people.panel.withdrawLink', { name: first })}
              </button>{' '}
              {t('classrooms.people.panel.withdrawRest')}
            </p>
            <p className="flex items-start gap-2.5 rounded-lg bg-[rgb(var(--state-info-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-info-fg))]">
              <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>{t('classrooms.people.panel.whatStays', { name: first, date: longDate(today, calendar) })}</span>
            </p>
          </div>
          <div ref={footerRef} className="flex flex-wrap items-center gap-2 bg-[rgb(var(--background-primary))] px-5 py-4">
            <Button variant="danger" onClick={remove} disabled={busy} isLoading={busy}>
              {t('classrooms.people.panel.remove')}
            </Button>
            <Button variant="ghost" onClick={() => setRemoving(false)} disabled={busy}>
              {t('classrooms.people.panel.keep', { name: first })}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2 bg-[rgb(var(--background-primary))] px-5 py-4">
          <Button variant="outline" size="sm" onClick={openProfile}>
            {t('classrooms.people.panel.openProfile')}
          </Button>
          <span className="flex-1" />
          {onRemoved && (
            <Button
              ref={removeRef}
              variant="outline"
              size="sm"
              onClick={() => setRemoving(true)}
              className="border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg))]"
            >
              <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
              {t('classrooms.people.panel.remove')}
            </Button>
          )}
        </div>
      )}
    </aside>
  )
}
