/**
 * S5 Enrollments on a phone (/students?tab=enrollments, #717 plan §4 B2):
 * the current year and which day of it today is, four counts (enrolled from
 * the server's summary; joined, left and never came from the year's
 * enrollments), and Waiting / Joined / Left. Waiting is a paged list of
 * students whose admission was never finished; a tap opens the admit sheet.
 * No student roster drain.
 */
import { useEffect, useMemo, useState } from 'react'
import type { StudentResponseDto } from '@aibrains/shared-types'
import { Avatar, Button, EmptyState, GroupedList, ListRow, MobilePageFrame, SegmentedControl } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useResourcePermissions } from '@edforge/abac'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { useActiveSchoolId } from '../../../../stores/app.store'
import { useCurrentAcademicYear } from '../../../../hooks/useSchool'
import { flattenEnrollmentPages, useEnrollmentSummary, useEnrollments } from '../../../../hooks/useEnrollments'
import { useStudentTotal, useStudents } from '../../../../hooks/useStudents'
import { dayOfYear, joinedAs, sortForStage, stageCounts, stageDate, stageOf } from '../../../../lib/school/enrollments'
import { fullName } from '../../../../lib/school/students'
import { gradeName } from '../../curriculum/labels'
import { AdmitSheet } from './AdmitSheet'
import { usePush } from './push'

type Segment = 'waiting' | 'joined' | 'left'
const PAGE = 25

export function PhoneEnrollments() {
  const { t, formatNumber } = useAcademicsI18n()
  const push = usePush()
  const schoolId = useActiveSchoolId() || ''
  const perms = useResourcePermissions('students')
  const { today, format } = useSchoolDate()
  const year = useCurrentAcademicYear(schoolId)
  const yearId = year.data?.yearId ?? ''
  const summary = useEnrollmentSummary({ schoolId, yearId })
  const list = useEnrollments({ schoolId, yearId, limit: 200, enabled: !!yearId })
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, list.data?.pages.length])
  const waitingTotal = useStudentTotal(schoolId, { status: 'pending' })
  const waiting = useStudents({ schoolId, filters: { status: 'pending' }, limit: PAGE })
  const [segment, setSegment] = useState<Segment | null>(null)
  const [admitting, setAdmitting] = useState<StudentResponseDto | null>(null)
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.enrollments.${key}`, o)

  const enrollments = useMemo(() => flattenEnrollmentPages(list.data), [list.data])
  const joined = useMemo(() => sortForStage(enrollments.filter((e) => stageOf(e) === 'enrolled' && joinedAs(e) !== 'returning')), [enrollments])
  const left = useMemo(() => sortForStage(enrollments.filter((e) => stageOf(e) === 'left' || stageOf(e) === 'noshow')), [enrollments])
  const counts = useMemo(() => stageCounts(enrollments, 0), [enrollments])
  const pending = useMemo(() => (waiting.data?.pages ?? []).flatMap((p) => p.items), [waiting.data])
  const waitingCount = waitingTotal.data ?? null
  const active: Segment = segment ?? (waitingCount ? 'waiting' : 'joined')
  const counting = list.isLoading || !!hasNextPage

  const day = year.data ? dayOfYear(year.data.startDate, year.data.endDate, today) : null
  const subtitle = year.data ? [year.data.name, day ? k('day', { day: formatNumber(day.day), total: formatNumber(day.total) }) : ''].filter(Boolean).join(' · ') : undefined
  const cells: { key: string; value: number | null }[] = [
    { key: 'enrolled', value: summary.data?.totalEnrolled ?? null },
    { key: 'joined', value: counting ? null : counts.joined },
    { key: 'left', value: counting ? null : counts.left },
    { key: 'noshow', value: counting ? null : counts.noshow },
  ]

  const state = year.isLoading ? 'loading' : year.isError && !year.data ? 'error' : 'ready'
  const row = (e: (typeof joined)[number]) => {
    const st = stageOf(e)
    const date = stageDate(e)
    const grade = gradeName(e.gradeLevel, t)
    const what = st === 'noshow' ? k('neverCame', { grade }) : date ? k(st === 'enrolled' ? 'joinedOn' : 'leftOn', { grade, date: format(date, 'monthDay') }) : grade
    return (
      <ListRow
        key={e.enrollmentId}
        leading={<Avatar decorative name={e.studentName ?? ''} src={personPicture('student', e.studentId)} size="md" className="ring-0" />}
        title={e.studentName || t('school.students.enrollments.unknownStudent')}
        subtitle={what}
        {...push({ to: '/students/$studentId', params: { studentId: e.studentId } })}
      />
    )
  }

  return (
    <MobilePageFrame
      title={k('title')}
      subtitle={subtitle}
      chrome="pushed"
      back={{ label: k('back'), ...push({ to: '/students', search: {} }) }}
      state={state}
      onRetry={() => void year.refetch()}
      errorTitle={k('error')}
    >
      {!year.data ? (
        <EmptyState size="card" title={k('noYear')} />
      ) : (
        <>
          <dl aria-label={k('countsLabel')} className="m-0 grid grid-cols-4 overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]">
            {cells.map((c) => (
              <div key={c.key} className="flex flex-col-reverse items-center gap-0.5 border-l border-[rgb(var(--border-secondary))] px-1 py-3 first:border-l-0">
                <dt className="text-center text-sm text-[rgb(var(--text-secondary))]">{k(`count.${c.key}`)}</dt>
                <dd className="m-0 text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{c.value === null ? '…' : formatNumber(c.value)}</dd>
              </div>
            ))}
          </dl>

          <SegmentedControl
            aria-label={k('segments')}
            value={active}
            onChange={(v) => setSegment(v as Segment)}
            tabs={[
              { id: 'waiting', label: waitingCount ? k('waitingN', { value: formatNumber(waitingCount) }) : k('waiting') },
              { id: 'joined', label: k('joined') },
              { id: 'left', label: k('left') },
            ]}
          />

          {active === 'waiting' ? (
            waiting.isLoading ? (
              <p className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">{t('studentsModule.phone.loading')}</p>
            ) : pending.length === 0 ? (
              <EmptyState size="card" title={k('empty.waiting')} />
            ) : (
              <>
                <GroupedList aria-label={k('waiting')} footer={perms.edit ? undefined : k('askToAdmit')}>
                  {pending.map((s) => (
                    <ListRow
                      key={s.studentId}
                      leading={<Avatar decorative name={fullName(s)} src={personPicture('student', s.studentId)} size="md" className="ring-0" />}
                      title={fullName(s)}
                      subtitle={[s.currentGradeLevel ? gradeName(s.currentGradeLevel, t) : '', s.createdAt ? k('applied', { date: format(s.createdAt, 'monthDay') }) : ''].filter(Boolean).join(' · ')}
                      {...(perms.edit ? { onPress: () => setAdmitting(s) } : push({ to: '/students/$studentId', params: { studentId: s.studentId } }))}
                    />
                  ))}
                </GroupedList>
                {waiting.hasNextPage && (
                  <Button variant="secondary" size="lg" onClick={() => void waiting.fetchNextPage()} isLoading={waiting.isFetchingNextPage}>
                    {t('studentsModule.phone.more', { count: PAGE })}
                  </Button>
                )}
              </>
            )
          ) : counting && enrollments.length === 0 ? (
            <p className="m-0 px-4 text-base text-[rgb(var(--text-secondary))]">{t('studentsModule.phone.loading')}</p>
          ) : (active === 'joined' ? joined : left).length === 0 ? (
            <EmptyState size="card" title={k(`empty.${active}`)} />
          ) : (
            <GroupedList aria-label={k(active)}>{(active === 'joined' ? joined : left).map(row)}</GroupedList>
          )}

          <AdmitSheet student={admitting} schoolId={schoolId} yearId={yearId} onClose={() => setAdmitting(null)} />
        </>
      )}
    </MobilePageFrame>
  )
}
