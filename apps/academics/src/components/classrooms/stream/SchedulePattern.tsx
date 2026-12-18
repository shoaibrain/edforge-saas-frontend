import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Sheet, cn, focusRing, useIsPhone } from '@edforge/ui'
import { localDigits, periodClockLabel, weekdayName } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { weekCounts, type ClassDay, type ClassSubject } from '../../../lib/classroom-stream'

const SCHOOL_DAYS = [0, 1, 2, 3, 4, 5]

function minutesBetween(a: string, nowMin: number) {
  const [h, m] = a.split(':').map(Number)
  return (h || 0) * 60 + (m || 0) - nowMin
}

export function SchedulePattern({ day, subjects, nowMin }: { day: ClassDay | null; subjects: readonly ClassSubject[]; nowMin: number }) {
  const { t, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const phone = useIsPhone()
  const [week, setWeek] = useState(false)
  if (!subjects.length) return null
  const n = (v: number) => localDigits(String(v), lang)
  const cur = day?.current?.subject ? day.current : null
  const next = day?.next ?? null
  const say = day
    ? cur
      ? t('classrooms.stream.schedule.now', { period: cur.period.name, subject: cur.subject!.subject, teacher: cur.subject!.teacher ?? '', minutes: n(Math.max(1, minutesBetween(cur.period.end, nowMin))) })
      : day.now === null && nowMin >= day.endMin
        ? t('classrooms.stream.schedule.over')
        : t('classrooms.stream.schedule.before')
    : t('classrooms.stream.schedule.noClasses')
  return (
    <section aria-label={t('classrooms.stream.schedule.label')} className="mb-5 flex flex-col gap-2.5" data-schedule="">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="m-0 flex-1 text-sm leading-5 text-text-primary">
          {cur && <span aria-hidden="true" className="me-1.5 inline-block h-2 w-2 rounded-full bg-state-danger-mark align-middle" />}
          {say}
          {next?.subject && (
            <span className="ms-3 text-text-secondary">{t('classrooms.stream.schedule.next', { subject: next.subject.subject, time: periodClockLabel(next.period.start, lang) })}</span>
          )}
        </p>
        <button type="button" onClick={() => setWeek(true)} className={cn('inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-tint-ink', focusRing)}>
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.stream.schedule.week')}
        </button>
      </div>
      {day && (
        <div aria-hidden="true">
          <div className="relative flex h-2 items-center gap-0.5">
            {day.segments.map((s) => (
              <span
                key={s.period.periodId}
                style={{ flexGrow: s.minutes }}
                className={cn('relative min-w-0 basis-0 overflow-hidden rounded-full', s.subject ? 'h-2' : 'h-1', s.done >= 1 ? 'bg-state-neutral-mark' : 'bg-track')}
              >
                {s.current && <span className="absolute inset-y-0 start-0 bg-tint" style={{ width: `${Math.round(s.done * 100)}%` }} />}
              </span>
            ))}
            {day.now !== null && <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-state-danger-mark" style={{ insetInlineStart: `${day.now * 100}%` }} />}
          </div>
          {!phone && (
            <div className="mt-1.5 flex gap-0.5">
              {day.segments.map((s) => (
                <span key={s.period.periodId} style={{ flexGrow: s.minutes }} className="min-w-0 basis-0 truncate text-xs leading-4 text-text-secondary">
                  <span className={cn('block truncate font-medium', s.current ? 'text-tint-ink' : 'text-text-primary')}>{s.subject?.subject ?? s.period.name}</span>
                  <span className="block truncate tabular-nums">{periodClockLabel(s.period.start, lang)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <Sheet open={week} onClose={() => setWeek(false)} title={t('classrooms.stream.schedule.weekTitle')}>
        <WeekTable subjects={subjects} />
      </Sheet>
    </section>
  )
}

function WeekTable({ subjects }: { subjects: readonly ClassSubject[] }) {
  const { t, i18n } = useAcademicsI18n()
  const lang = i18n.language
  const rows = weekCounts(subjects)
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((r) => (
        <li key={r.subject.sectionId} className="flex items-center gap-3 border-b border-separator py-2.5 last:border-b-0">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-text-primary">{r.subject.subject}</span>
            {r.subject.teacher && <span className="block text-xs text-text-secondary">{r.subject.teacher}</span>}
          </span>
          <span className="flex gap-1" aria-label={t('classrooms.stream.schedule.perWeek', { count: r.total, n: localDigits(String(r.total), lang) })}>
            {SCHOOL_DAYS.map((d) => (
              <span key={d} aria-hidden="true" title={weekdayName(d, lang)} className={cn('grid h-6 w-6 place-items-center rounded-md text-xs tabular-nums', r.days[d] ? 'bg-tint-soft text-tint-ink' : 'text-text-tertiary')}>
                {r.days[d] ? localDigits(String(r.days[d]), lang) : weekdayName(d, lang, 'narrow')}
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}
