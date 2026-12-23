/**
 * Time kit golden page (rulebook 5.9): the Calendar head as the approved week
 * draws it for the organization admin of Alder Ridge School on Wednesday,
 * February 10, 2027. The grid under it belongs to the calendar engine. Phones
 * and tablets hand Add to the dock, so the head drops it there; phones show
 * the title and the date line only.
 */
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Segmented, TimeActions, TimeDateLine, useTimeKeys, VIEW_KEYS, type TimePeriod, type TimeView } from '@edforge/ui'

const LINE: Record<TimeView, readonly [string, string]> = {
  day: ['Wednesday, February 10, 2027', 'Winter term'],
  week: ['February 8 to 12, 2027', 'Week 9 of winter term'],
  month: ['February 2027', 'Winter term'],
  term: ['Winter term', 'November 30 to February 26'],
  year: ['2026–27', 'August to July'],
  schedule: ['From today, February 10', 'Winter term'],
}

const VIEWS: readonly { value: TimePeriod; label: string; key?: string }[] = [
  { value: 'day', label: 'Day', key: VIEW_KEYS.day },
  { value: 'week', label: 'Week', key: VIEW_KEYS.week },
  { value: 'month', label: 'Month', key: VIEW_KEYS.month },
  { value: 'term', label: 'Term' },
  { value: 'year', label: 'Year', key: VIEW_KEYS.year },
]

export default function TimeGolden() {
  const [view, setView] = useState<TimeView>('week')
  const [period, setPeriod] = useState<TimePeriod>('week')
  const [moves, setMoves] = useState(0)
  const pick = (v: TimePeriod) => {
    setPeriod(v)
    setView(v)
  }
  const today = () => setMoves(0)
  const step = (n: number) => () => setMoves((m) => m + n)
  useTimeKeys({ onToday: today, onPrevious: step(-1), onNext: step(1), onView: pick, views: VIEWS.map((v) => v.value) })
  const [when, where] = LINE[view]
  return (
    <div data-golden="time" data-moves={moves} className="flex flex-wrap items-end gap-3 pb-5 pt-2">
      <div className="min-w-60 flex-1">
        <h1
          className={
            /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
            'ef-display m-0 text-[30px] leading-9 touch:text-2xl touch:leading-7.5'
          }
        >
          Calendar
        </h1>
        <p className="mb-0 mt-1 text-sm leading-6 text-text-secondary">
          <TimeDateLine period={when} place={where} />
        </p>
      </div>
      <TimeActions
        className="phone:hidden"
        view={view}
        onPrevious={step(-1)}
        onToday={today}
        onNext={step(1)}
        views={<Segmented fit aria-label="View" options={VIEWS} value={view === 'schedule' ? null : period} onChange={pick} />}
        onSchedule={() => setView(view === 'schedule' ? period : 'schedule')}
        add={
          <a href="#add-an-event" className="ef-sbtn filled touch:hidden">
            <Plus aria-hidden="true" strokeWidth={1.75} />
            Add an event
          </a>
        }
      />
    </div>
  )
}
