import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, weekdayName } from '@edforge/date-utils'
import { SchedulePreview, type ScheduleItem } from '@edforge/ui'
import { useClassPeriods } from '../../hooks/useWeekClosures'
import type { SectionLite } from '../../lib/people'

export interface ScheduleRoom {
  classroom: SectionLite
  periodName?: string
  roomNumber?: string
  enrolled: number
  capacity: number
  support: boolean
}

const titleOf = (c: SectionLite) => [c.courseName, c.sectionNumber ?? c.sectionIdentifier].filter(Boolean).join(' ') || '—'

/**
 * A teacher's classrooms once each, by weekday: one card per school day on the
 * shared SchedulePreview. Tapping a class shows its details; a classroom with no
 * meetings is listed below instead of being dropped.
 */
export function ClassSchedule({ rooms, schoolId, schoolDays }: { rooms: readonly ScheduleRoom[]; schoolId: string | null; schoolDays: readonly number[] }) {
  const { t, i18n } = useTranslation('people')
  const periods = useClassPeriods(rooms.some((r) => r.classroom.meetings?.length) ? schoolId : null)
  const [picked, setPicked] = useState<string | null>(null)
  const n = (v: number) => localDigits(v, i18n.language)
  const known = new Map(periods.map((p) => [p.periodId, p]))
  const days = [...schoolDays].sort((a, b) => a - b)

  const items: ScheduleItem[] = []
  const scheduled = new Set<string>()
  for (const r of rooms) {
    for (const m of r.classroom.meetings ?? []) {
      const p = known.get(m.classPeriodId)
      if (!p || !days.includes(m.dayOfWeek)) continue
      scheduled.add(r.classroom.sectionId)
      items.push({
        id: `${r.classroom.sectionId}:${m.dayOfWeek}:${m.classPeriodId}`,
        date: String(m.dayOfWeek),
        start: p.startTime,
        end: p.endTime,
        title: titleOf(r.classroom),
        detail: [p.classPeriodName, r.roomNumber, r.support ? t('profile.week.support') : ''].filter(Boolean).join(' · '),
        tone: r.support ? 'event' : 'exam',
      })
    }
  }
  const pickedRoom = rooms.find((r) => r.classroom.sectionId === picked)
  const unscheduled = rooms.filter((r) => !scheduled.has(r.classroom.sectionId))

  const card = (r: ScheduleRoom) => (
    <div key={r.classroom.sectionId} className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-primary))] p-4">
      <p className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{titleOf(r.classroom)}</p>
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
        {[r.classroom.courseCode, r.periodName, r.roomNumber, r.capacity > 0 ? `${n(r.enrolled)} / ${n(r.capacity)}` : n(r.enrolled)].filter(Boolean).join(' · ')}
      </p>
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      {items.length > 0 && (
        <SchedulePreview
          label={t('profile.week.timetable')}
          items={items}
          days={days.map((d) => ({ date: String(d), label: weekdayName(d, i18n.language, 'short') }))}
          density="compact"
          showEmptyDays
          emptyLabel={t('profile.rooms.freeDay')}
          onSelect={(item) => setPicked(item.id.split(':')[0] ?? null)}
        />
      )}
      {pickedRoom && <div aria-live="polite">{card(pickedRoom)}</div>}
      {unscheduled.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="m-0 text-sm font-semibold text-[rgb(var(--text-tertiary))]">{t('profile.rooms.unscheduled')}</h4>
          {unscheduled.map(card)}
        </section>
      )}
    </div>
  )
}
