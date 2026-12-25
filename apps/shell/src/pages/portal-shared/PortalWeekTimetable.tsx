/**
 * PortalWeekTimetable — Beautifully rendered time-lattice week calendar.
 * Binds periods to chronological rows, matching prototype exactness.
 */

import { useMemo } from 'react'
import { addIsoDays, schoolToday, weekdayName } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import type { TimetableSlot, TimetableClassBlock } from '@edforge/ui'

export interface PortalWeekTimetableProps {
  periods: TimetableSlot[]
  blocks: TimetableClassBlock[]
  weekStartDate: string // e.g. '2026-04-06' (Monday)
}

function parseHour(timeLabel: string) {
  // e.g. "10:00:00" -> 10
  return parseInt(timeLabel.split(':')[0], 10)
}

function formatHourLabel(h: number) {
  const ampm = h >= 12 ? 'pm' : 'am'
  const hr = h % 12 || 12
  return `${hr} ${ampm}`
}

export function PortalWeekTimetable({
  periods,
  blocks,
  weekStartDate,
}: PortalWeekTimetableProps) {
  const { i18n } = useTranslation()
  const { language } = i18n
  const days = useMemo(() => {
    const todayIso = schoolToday()
    return Array.from({ length: 5 }).map((_, i) => {
      const iso = addIsoDays(weekStartDate, i)
      const [y, m, d] = iso.split('-').map(Number)
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
      return {
        iso,
        dayName: weekdayName(dow, language, 'short').toUpperCase(),
        dateNum: d,
        isActive: iso === todayIso,
      }
    })
  }, [weekStartDate, language])

  const rows = useMemo(() => {
    return [...periods].sort((a, b) => parseHour(a.startTime) - parseHour(b.startTime))
  }, [periods])

  const getBlockStyles = (blockName: string) => {
    const n = blockName.toLowerCase()
    if (n.includes('break') || n.includes('recess') || n.includes('lunch')) {
      return 'break'
    }
    if (n.includes('math') || n.includes('arithmetic')) return 'blue'
    if (n.includes('chem') || n.includes('science')) return 'red'
    return 'green'
  }

  return (
    <div className="fp-timetable-wrap">
      <div className="fp-tt-grid">
        {/* Header Row */}
        <div className="fp-tt-header">
          <div />
          {days.map((d) => (
            <div key={d.iso} className="fp-tt-col">
              <div className="fp-tt-col-day">{d.dayName}</div>
              <div className={`fp-tt-col-date ${d.isActive ? 'active' : ''}`}>{d.dateNum}</div>
            </div>
          ))}
        </div>

        {/* Timeline Rows */}
        {rows.map((period) => {
          const hour = parseHour(period.startTime)

          return (
            <div key={period.periodNumber} className="fp-tt-row">
              <div className="fp-tt-time text-right pr-4">
                {formatHourLabel(hour)}
              </div>

              {[1, 2, 3, 4, 5].map((dayNum) => {
                const block = blocks.find((b) => b.periodNumber === period.periodNumber && b.dayOfWeek === dayNum)

                if (!block) {
                  return <div key={dayNum} className="fp-tt-block empty" />
                }

                const style = getBlockStyles(block.courseName)

                if (style === 'break') {
                  return (
                    <div key={dayNum} className="fp-tt-block break">
                      {block.courseName}
                    </div>
                  )
                }

                const teacherLast = block.teacherName?.trim().split(/\s+/).pop()

                return (
                  <div key={dayNum} className={`fp-tt-block ${style}`}>
                    <h4>{block.courseName}</h4>
                    <span>
                      Rm {block.room ?? 'TBD'}
                      {teacherLast ? ` • ${teacherLast}` : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
