/**
 * The Classes quick look (S-2, FS-14 frame): the room and class teacher,
 * today's attendance, this week's bars, today's periods and the size against
 * the room, then the one next step: "Choose a class teacher" when there is
 * none, "Remind {teacher}" while attendance isn't in, otherwise "Open class".
 *
 * This week reads the class's own register one school day at a time, only
 * for the class that is open (never once per row).
 */
import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Bell, Clock, UserPlus } from 'lucide-react'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { periodClockLabel } from '@edforge/date-utils'
import { Button, QuickLookCard } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { fallbackWeekend } from '../../../lib/progress'
import { atSchool } from '../../../lib/school/attendance'
import { classesToday } from '../../../lib/teacher-classes'
import { getSectionAttendanceByDate } from '../../../services/academics.service'
import { sectionAttendanceKeys } from '../../../hooks/useSectionAttendance'
import { useSchoolClassPeriods } from '../../../hooks/useScheduleResources'
import type { PhoneClassRow } from '../classrooms/usePhoneClasses'
import { nearlyFull, type ClassRow } from './classes-model'

export interface ClassQuickLookProps {
  row: ClassRow
  /** The class's classrooms (its register and its subjects). */
  classrooms: readonly PhoneClassRow[]
  schoolId: string
  today: string
  weekday: number
  num: (n: number) => string
  asOf: string | null
  counselor: boolean
  canRemind: boolean
  /** "Choose a class teacher", when this person may change the class. */
  onChoose?: () => void
  onRemind: () => void
  onOpenClass: () => void
  onClose: () => void
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function ClassQuickLook({ row, classrooms, schoolId, today, weekday, num, asOf, counselor, canRemind, onChoose, onRemind, onOpenClass, onClose }: ClassQuickLookProps) {
  const { t, i18n } = useAcademicsI18n()
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem
  const days = useMemo(() => {
    const weekend = fallbackWeekend(calendarSystem)
    return Array.from({ length: weekday + 1 }, (_, i) => ({ day: addDays(today, i - weekday), dow: i })).filter((d) => !weekend.includes(d.dow))
  }, [today, weekday, calendarSystem])
  const week = useQueries({
    queries: days.map(({ day }) => ({
      queryKey: sectionAttendanceKeys.records(row.id, schoolId, day),
      queryFn: async () => (await getSectionAttendanceByDate(row.id, schoolId, day)).items,
      enabled: !counselor && !!schoolId,
      staleTime: 60 * 1000,
    })),
  })
  const bars = days
    .map((d, i) => {
      const records = week[i]?.data
      const tally = records ? atSchool(records) : null
      return { ...d, rate: tally?.rate ?? null }
    })
    .filter((d) => d.rate !== null)

  const periods = useSchoolClassPeriods(schoolId, !counselor)
  const todays = useMemo(
    () => classesToday(classrooms.map((c) => ({ ...c, title: c.subject || c.title })), periods.data?.items ?? [], weekday).filter((x) => x.start),
    [classrooms, periods.data, weekday],
  )

  const sub = [row.room, row.teacherName ? t('classes.ql.classTeacher', { name: row.teacherName }) : t('classes.ql.noTeacherYet')].filter(Boolean).join(' · ')
  const full = nearlyFull(row.students, row.capacity)
  const first = row.teacherName?.split(' ')[0] ?? ''

  const next = counselor ? null : !row.teacherName && onChoose ? (
    <Button onClick={onChoose}>
      <UserPlus className="h-4 w-4" aria-hidden="true" />
      {t('classes.ql.choose')}
    </Button>
  ) : row.today === 'notTaken' && canRemind && row.teacherId ? (
    <Button onClick={onRemind}>
      <Bell className="h-4 w-4" aria-hidden="true" />
      {t('classes.ql.remindTeacher', { name: first })}
    </Button>
  ) : null

  return (
    <QuickLookCard
      recordId={row.id}
      title={row.name}
      sub={sub}
      onClose={onClose}
      record={{ label: t('classes.ql.open'), onOpen: onOpenClass }}
      actions={next}
    >
      <div className="flex flex-col gap-4">
        {!counselor && row.today === 'taken' && row.present !== undefined && (
          <p className="m-0 text-sm leading-5.5 tabular-nums text-text-secondary">
            <b className="font-semibold text-text-primary">{t('classes.present', { present: num(row.present), total: num(row.students) })}</b> {t('classes.ql.presentToday')}
            {asOf && <span className="text-phone-footnote"> · {t('classes.facts.asOf', { time: asOf })}</span>}
          </p>
        )}
        {!counselor && row.today === 'notTaken' && (
          <div role="status" className="flex items-start gap-3 rounded-xl bg-state-warning-bg px-3.5 py-3 text-sm leading-5 text-state-warning-fg">
            <Clock className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
            <span className="flex-1">{t('classes.ql.notIn')}</span>
          </div>
        )}
        {!counselor && bars.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{t('classes.ql.week')}</h3>
            {bars.map((b) => (
              <div key={b.day} className="flex items-center gap-3 text-phone-footnote leading-4.5">
                <span className="w-10 text-text-primary">{new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${b.day}T00:00:00Z`))}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-track" aria-hidden="true">
                  <i className="block h-full origin-left rounded-full bg-text-secondary" style={{ transform: `scaleX(${(b.rate ?? 0) / 100})` }} />
                </span>
                <span className="w-10 text-end tabular-nums text-text-primary">{num(Math.round(b.rate ?? 0))}%</span>
              </div>
            ))}
          </div>
        )}
        {todays.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{t('classes.ql.periods')}</h3>
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-phone-footnote leading-4.5">
              {todays.map(({ row: c, start }) => (
                <li key={c.id} className="flex justify-between gap-3">
                  <span className="truncate text-text-primary">{c.title}</span>
                  <span className="whitespace-nowrap tabular-nums text-text-secondary">{periodClockLabel(start!, i18n.language)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-col gap-1">
          <h3 className="m-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{t('classes.ql.size')}</h3>
          <p className="m-0 text-phone-footnote leading-4.5 text-text-primary">
            {row.capacity
              ? t('classes.ql.sizeLine', { students: num(row.students), capacity: num(row.capacity) })
              : t('classes.ql.sizeNoCapacity', { students: num(row.students) })}
            {full && <> {t('classes.ql.nearlyFull')}</>}
          </p>
        </div>
      </div>
    </QuickLookCard>
  )
}
