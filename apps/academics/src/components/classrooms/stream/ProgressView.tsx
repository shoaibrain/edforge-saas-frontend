import { useCallback, useMemo } from 'react'
import { Avatar, Button, Skeleton, cn } from '@edforge/ui'
import { formatSchoolTime, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classProgress, dayRegisters, whoNeedsALook, type LookStudent, type StreamPersona } from '../../../lib/classroom-stream'
import { recordSees } from '../../../lib/school/studentRecord'
import { useStudentProfile } from '../../../hooks/useStudents'
import { useYearExams } from '../../../hooks/useExams'
import { usePublishedCards } from '../../students/record/results'
import { useStudentTerm } from '../../students/record/useStudentTerm'
import { ThisTerm } from '../../students/record/OverviewPane'
import type { ClassroomStream } from './useClassroomStream'
import { CARD } from './StreamView'
import { useDayWords } from './streamText'

const TITLE = 'm-0 text-lg font-semibold leading-6.5 text-text-primary'
const MARK: Record<LookStudent['recent'][number], string> = { present: 'bg-state-neutral-mark', absent: 'bg-state-danger-mark', late: 'bg-state-warning-mark' }

export function StaffProgress({ stream, classLabel, onOpenStudent }: { stream: ClassroomStream; classLabel: string; onOpenStudent: (studentId: string) => void }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const words = useDayWords()
  const registers = useMemo(() => dayRegisters(stream.termDays, stream.names), [stream.termDays, stream.names])
  const progress = useMemo(() => classProgress(registers), [registers])
  const look = useMemo(() => whoNeedsALook(stream.termDays, stream.names), [stream.termDays, stream.names])

  if (stream.termDenied) return <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.progress.denied')}</p>
  if (stream.termLoading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (progress.rate === null) return <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.progress.none')}</p>

  const slips = progress.lowestWeekday && progress.highestWeekday && progress.highestWeekday.pct - progress.lowestWeekday.pct >= 2 ? progress.lowestWeekday : null
  const months = new Map<string, typeof progress.days>()
  for (const d of progress.days) {
    const key = words.month(d.date)
    months.set(key, [...(months.get(key) ?? []), d])
  }
  return (
    <div className="flex flex-col gap-8" data-progress="staff">
      <header>
        <p className="m-0 font-display text-2xl font-semibold leading-8 text-text-primary">
          {t('classrooms.stream.progress.lead', { name: classLabel, pct: formatNumber(progress.rate) })}
          {slips ? ` ${t('classrooms.stream.progress.slips', { day: weekdayName(slips.day, lang) })}` : ''}
        </p>
        <p className="m-0 mt-1 text-sm text-text-secondary">
          {t('classrooms.stream.progress.asOf', { time: formatSchoolTime(new Date(stream.termAsOf || Date.now()), { timeZone: stream.timeZone, language: lang }), count: progress.days.length, n: formatNumber(progress.days.length) })}
        </p>
      </header>

      <section aria-labelledby="progress-look" className="flex flex-col gap-3">
        <h2 id="progress-look" className={TITLE}>
          {t('classrooms.stream.progress.look')}
        </h2>
        {look.students.length === 0 ? (
          <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.progress.allSteady')}</p>
        ) : (
          <>
            <ul className={cn(CARD, 'm-0 list-none p-0')}>
              {look.students.map((s) => (
                <li key={s.studentId} className="flex flex-wrap items-center gap-3 border-b border-separator px-4 py-3 last:border-b-0">
                  <Avatar size="sm" name={s.name} personId={s.studentId} personKind="student" />
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block text-sm font-semibold text-text-primary">{s.name}</span>
                    <span className="block text-sm text-text-secondary">
                      {s.kind === 'away'
                        ? s.weekday
                          ? t('classrooms.stream.progress.awayOn', { n: formatNumber(s.count), count: s.count, on: formatNumber(s.weekday.count), day: weekdayName(s.weekday.day, lang) })
                          : t('classrooms.stream.progress.away', { n: formatNumber(s.count), count: s.count })
                        : t('classrooms.stream.progress.late', { n: formatNumber(s.count), count: s.count })}
                    </span>
                  </span>
                  <span aria-hidden="true" className="flex items-end gap-0.5">
                    {s.recent.map((m, i) => (
                      <i key={i} className={cn('w-1 rounded-[1px]', m === 'present' ? 'h-2' : 'h-4', MARK[m])} />
                    ))}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => onOpenStudent(s.studentId)}>
                    {t('classrooms.stream.progress.openRecord')}
                  </Button>
                </li>
              ))}
            </ul>
            <p className="m-0 text-sm text-text-secondary">
              {t('classrooms.stream.progress.lookOf', { k: formatNumber(look.students.length), of: formatNumber(look.of), rest: formatNumber(look.of - look.students.length) })}
            </p>
          </>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section aria-labelledby="progress-days" className={cn(CARD, 'flex flex-col gap-3 p-4')}>
          <h2 id="progress-days" className="m-0 text-base font-semibold text-text-primary">
            {t('classrooms.stream.progress.days')}
          </h2>
          <div role="img" aria-label={t('classrooms.stream.progress.daysAria', { pct: formatNumber(progress.rate), n: formatNumber(progress.days.length) })} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-end gap-x-3 gap-y-2">
            {[...months.entries()].map(([month, list]) => (
              <div key={month} className="contents">
                <span aria-hidden="true" className="truncate text-xs font-semibold text-text-secondary">
                  {month}
                </span>
                <span aria-hidden="true" className="flex h-8 items-end gap-0.5">
                  {list.map((d) => (
                    <i key={d.date} title={`${words.dayMonth(d.date)} · ${d.pct}%`} className={cn('w-1.5 rounded-[2px]', d.pct < 85 ? 'bg-state-warning-mark' : 'bg-tint')} style={{ height: `${Math.max(8, d.pct)}%` }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>
        {progress.weekdays.length > 1 && (
          <section aria-labelledby="progress-weekdays" className={cn(CARD, 'flex flex-col gap-3 p-4')}>
            <h2 id="progress-weekdays" className="m-0 text-base font-semibold text-text-primary">
              {t('classrooms.stream.progress.weekdays')}
            </h2>
            <ul className="m-0 flex list-none items-end gap-3 p-0">
              {progress.weekdays.map((w) => (
                <li key={w.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs tabular-nums text-text-secondary">{formatNumber(w.pct)}%</span>
                  <span aria-hidden="true" className="flex h-16 w-full items-end">
                    <i className={cn('w-full rounded-md', slips?.day === w.day ? 'bg-state-warning-mark' : 'bg-track')} style={{ height: `${Math.max(10, (w.pct - 50) * 2)}%` }} />
                  </span>
                  <span className="text-xs text-text-secondary">{weekdayName(w.day, lang, 'short')}</span>
                </li>
              ))}
            </ul>
            {slips && <p className="m-0 text-sm text-text-secondary">{t('classrooms.stream.progress.weekdaySay', { day: weekdayName(slips.day, lang), pct: formatNumber(slips.pct) })}</p>}
          </section>
        )}
      </div>
    </div>
  )
}

export function FamilyProgress({ studentId, schoolId, yearId, persona }: { studentId: string; schoolId: string; yearId: string; persona: StreamPersona }) {
  const { t } = useAcademicsI18n()
  const sees = recordSees(persona === 'student' ? 'student' : 'parent')
  const profile = useStudentProfile({ studentId, schoolId })
  const term = useStudentTerm(studentId, schoolId, yearId)
  const published = usePublishedCards(profile.data?.currentEnrollment?.enrollmentId)
  const exams = useYearExams(schoolId, yearId, !!yearId)
  const examName = useCallback((id: string) => exams.data?.items.find((e) => e.examId === id)?.examName ?? t('studentRecord.results.exam'), [exams.data, t])
  return (
    <div data-progress="family">
      <ThisTerm term={term} card={published.cards.at(-1) ?? null} sees={sees} examName={examName} />
    </div>
  )
}
