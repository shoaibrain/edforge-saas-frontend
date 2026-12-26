/**
 * A teacher's days before a new school opens (design shell/today/new-school):
 * their own class in seats, to try tapping before the day, and their first
 * day's lessons. Anyone else's Today is the page it was given.
 */
import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSectionRoster, useSectionsSummary, useTimetable } from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { Hours, Seats } from '@edforge/ui'
import { useClassPeriods } from '../../../hooks/useClassPeriods'
import { useHomeAcademicYear } from '../../../hooks/useHomeData'
import { useSettings } from '../../../lib/shell-context'
import * as tenantService from '../../../services/tenant.service'
import { seatsSaid, teacherDay } from './model/first-days'
import { clock } from './model/words'
import { Headline, NewSchoolPage } from './NewSchoolSetup'
import { useSchoolClock } from './useSchoolClock'

export function TeacherCountdown({ schoolId, children }: { schoolId: string; children: ReactNode }) {
  const settings = useSettings()
  const today = schoolToday(settings.timezone)
  const now = useSchoolClock(settings.timezone)
  const current = useHomeAcademicYear(schoolId)
  const begun = !!current.data?.startDate && current.data.startDate.slice(0, 10) <= today
  const early = !current.isLoading && !begun
  const years = useQuery({ queryKey: ['new-school-years', schoolId], queryFn: () => tenantService.getAcademicYears(schoolId), enabled: early })
  const list = years.data ?? []
  const firstDay = [...list].map((y) => y.startDate.slice(0, 10)).sort()[0]
  const before = early && !!firstDay && today < firstDay && !list.some((y) => y.endDate.slice(0, 10) < today)

  const on = before ? schoolId : ''
  const classes = useSectionsSummary(on, { mine: true }, { canRead: before })
  const home = classes.state === 'ready' ? classes.data?.items.find((c) => !c.courseId) : undefined
  const roster = useSectionRoster(on, home?.sectionId, { date: firstDay, canRead: before && !!home })
  const timetable = useTimetable(on, { mine: true }, firstDay ?? '')
  const bell = useClassPeriods(on, before)
  const [away, setAway] = useState<ReadonlySet<string>>(new Set())

  // A teacher with no class of their own, or whose class can't be read, keeps the ordinary Today.
  const students = roster.state === 'ready' ? roster.data?.students ?? [] : []
  if (!before || !home?.sectionName || !students.length) return children

  const periods = timetable.state === 'ready' ? timetable.data?.periods ?? [] : []
  const day = teacherDay(today, firstDay, home.sectionName, periods)
  const firstBell = [...(bell.data?.items ?? [])].filter((p) => p.isAcademic).sort((a, b) => a.startTime.localeCompare(b.startTime))[0]?.startTime
  const room = periods.find((p) => p.sectionName === home.sectionName)?.room
  const people = students.flatMap((s) => (s.studentName ? [{ name: s.studentName, personId: s.studentId }] : []))

  return (
    <NewSchoolPage today={today} now={now}>
      <div className="grid items-start gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="teacher-first-day">
          <Headline
            id="teacher-first-day"
            title={[home.sectionName, firstBell ? `${day.when} at ${clock(firstBell)}` : day.when].join(', ')}
            line="On the day, tap anyone who isn’t here."
          />
          <p className="mb-4 mt-6 flex flex-wrap items-baseline justify-between gap-x-3">
            <b aria-live="polite" className="text-lg font-semibold leading-6.5">{seatsSaid(people.length, away.size)}</b>
            {room && <span className="text-sm text-text-secondary">{room}</span>}
          </p>
          <Seats
            people={people}
            label={home.sectionName}
            tap
            pressed={away}
            onPress={(p) =>
              setAway((was) => {
                const next = new Set(was)
                const id = p.personId ?? p.name
                if (!next.delete(id)) next.add(id)
                return next
              })
            }
          />
        </section>
        {day.rows.length > 0 && <Hours id="first-day-lessons" title={day.title} rows={day.rows.map((r) => ({ ...r, time: clock(r.time) }))} />}
      </div>
    </NewSchoolPage>
  )
}
