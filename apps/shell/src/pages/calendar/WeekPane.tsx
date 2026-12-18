/**
 * Week (FS-20, shell-calendar-week): the week runs on the bell, not the clock.
 * The left edge is the timetable's periods, every period the same height, with
 * a short band before and after school and the red now line at its place inside
 * the current period. One all-day lane above carries closures, exam weeks, fees
 * and leave (a leave that runs several days is one bar). Items are warm neutral
 * tiles with the layer's dot (CL-7); a teacher's own periods keep a 60px column.
 * On a phone the week is a strip of days with the picked day's list under it.
 */
import { useMemo, type CSSProperties } from 'react'
import { adMonthShort, periodClockLabel, bsOf, layoutAllDay, minutesOf } from '@edforge/date-utils'
import { LoadingState, SkeletonRows, cn } from '@edforge/ui'
import type { CalendarEvent } from '@edforge/ui'
import { DayNumber } from '../../components/calendar/DayNumber'
import { ItemTile } from '../../components/calendar/ItemTile'
import { LayerDot } from '../../components/calendar/LayerDot'
import { QuickLook, type QuickLookData } from '../../components/calendar/QuickLook'
import { joinLeaveRuns } from '../../lib/calendar/runs'
import type { LayeredEvent } from '../../lib/calendar/source'
import { bandsOf, heightOf, layoutDay, yOf, type BellPeriod, type DayBox } from '../../lib/calendar/weekLayout'
import { usePageText, weekdayOf } from './text'

export interface OwnPeriod {
  id: string
  /** AD day. */
  date: string
  startTime: string
  endTime: string
  /** "10 A". */
  section: string
  room: string | null
  course: string | null
}

export interface WeekPaneProps {
  /** The week's seven AD days. */
  week: readonly string[]
  today: string
  /** The picked day. */
  selected: string
  daysOff: readonly number[]
  events: readonly LayeredEvent[]
  /** The school's bell: one period set. */
  bell: readonly BellPeriod[]
  /** The teacher's own periods. */
  own: readonly OwnPeriod[]
  /** Minutes into the school's day now, for the now line. */
  nowMinutes: number | null
  query: string
  loading: boolean
  phone: boolean
  pickedId?: string
  look: QuickLookData | null
  onSelectDay: (day: string) => void
  onSelectEvent: (event: CalendarEvent) => void
  onCloseLook: () => void
}

const matches = (title: string, query: string) => !query.trim() || title.toLowerCase().includes(query.trim().toLowerCase())
const timeOf = (e: LayeredEvent) => (e.time ? minutesOf(e.time) : null)
const coversDay = (e: LayeredEvent, day: string) => e.start <= day && (e.end && e.end > e.start ? e.end : e.start) >= day

// allow-presentation-style: a box's place comes from the bell's bands and the item's time
const place = (box: DayBox<unknown>): CSSProperties => ({
  top: box.top,
  height: box.height,
  zIndex: box.z,
  ...(box.left === 'auto' ? { right: 8 } : { left: box.left, width: box.width }),
})

export default function WeekPane(props: WeekPaneProps) {
  const text = usePageText()
  const { week, today, selected, daysOff, bell, own, nowMinutes, query, loading, phone, pickedId, look, onSelectDay, onSelectEvent, onCloseLook } = props
  const events = useMemo(() => joinLeaveRuns(props.events).filter((e) => matches(e.title, query)), [props.events, query])
  const bands = useMemo(() => bandsOf(bell), [bell])
  const gridHeight = heightOf(bands)
  const { t } = text
  const typeOf = (e: CalendarEvent) => t(`roles.${e.role}`)
  const title = (e: CalendarEvent) => (e.role === 'closure' ? t('month.closedNamed', { name: e.title }) : e.title)
  const timeLabel = (e: LayeredEvent) => (e.time ? text.n(periodClockLabel(e.time, text.lang)) : '')
  const dayLabel = (day: string) => `${text.weekday(day, 'long')} ${text.bsDay(day, false)}`

  if (loading) {
    return (
      <LoadingState label={t('loading')} size="page" aria-label={t('loading')}>
        <SkeletonRows rows={9} />
      </LoadingState>
    )
  }

  if (phone) {
    const items = events.filter((e) => coversDay(e, selected))
    const allDay = items.filter((e) => !e.time)
    const timed = items.filter((e) => e.time).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    const rows = [...allDay, ...timed]
    return (
      <section aria-label={t('week.title')} className="flex flex-col gap-3">
        <div role="tablist" aria-label={t('week.thisWeek')} className="grid grid-cols-7 gap-1">
          {week.map((day) => {
            const count = events.filter((e) => coversDay(e, day)).length
            const off = daysOff.includes(weekdayOf(day))
            const bs = bsOf(day)
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={day === selected}
                aria-label={`${dayLabel(day)}${day === today ? `, ${t('today')}` : ''}`}
                onClick={() => onSelectDay(day)}
                className={cn('flex min-h-16 flex-col items-center gap-0.5 rounded-xl py-1.5', day === selected && 'bg-[rgb(var(--background-secondary))] shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]')}
              >
                <span className="text-xs text-[rgb(var(--text-secondary))]">{Array.from(text.weekday(day))[0]}</span>
                <DayNumber today={day === today} off={off}>
                  {bs ? text.n(bs.day) : ''}
                </DayNumber>
                <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                  {Array.from({ length: Math.min(3, Math.ceil(count / 2)) }, (_, i) => (
                    <i key={i} className="h-1 w-1 rounded-full bg-[rgb(var(--text-tertiary))]" />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
        <div role="tabpanel" aria-label={dayLabel(selected)} className="overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]">
          <p className="m-0 border-b border-[rgb(var(--separator))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
            <b className="font-semibold text-[rgb(var(--text-primary))]">{selected === today ? t('today') : text.weekday(selected, 'long')}</b>{' '}
            {t('week.dayLine', { bs: text.bsDay(selected, false), ad: text.adDay(selected), count: rows.length, n: text.n(rows.length) })}
          </p>
          {rows.length === 0 && <p className="m-0 px-4 py-6 text-base text-[rgb(var(--text-secondary))]">{t('day.nothing')}</p>}
          <ul className="m-0 list-none p-0">
            {rows.map((e) => (
              <li key={e.id} className="border-b border-[rgb(var(--separator))] last:border-b-0">
                <button
                  type="button"
                  onClick={() => onSelectEvent(e)}
                  aria-label={[typeOf(e), timeLabel(e) || t('week.allDay'), title(e)].join(', ')}
                  className="flex min-h-14 w-full items-start gap-3 px-4 py-3 text-start"
                >
                  <span className="w-20 shrink-0 text-sm font-semibold text-[rgb(var(--text-primary))]">{timeLabel(e) || t('week.allDay')}</span>
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-start gap-2 text-base font-semibold text-[rgb(var(--text-primary))]">
                      <LayerDot layer={e.layer} className="mt-2" />
                      {title(e)}
                    </span>
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{typeOf(e)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <QuickLook sheet look={look} closeLabel={t('event.close')} onClose={onCloseLook} />
      </section>
    )
  }

  const columns = `64px ${week.map((d) => (daysOff.includes(weekdayOf(d)) ? 'minmax(3.5rem,0.42fr)' : 'minmax(0,1fr)')).join(' ')}`
  const allDay = events.filter((e) => !e.time)
  const lane = layoutAllDay(allDay, [week.map((ad) => ({ ad }))], 8)[0]
  const lanes = Math.max(1, lane?.lanes ?? 1)
  const nowTop = nowMinutes != null && bands.length > 0 ? yOf(nowMinutes, bands) : null
  const nowInGrid = nowMinutes != null && bands.length > 0 && nowMinutes >= bands[0]!.start && nowMinutes <= bands[bands.length - 1]!.end
  const clock = (minutes: number) => text.n(periodClockLabel(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`, text.lang))
  const nowLabel = nowMinutes != null ? clock(nowMinutes) : ''

  const columnsOut = week.map((day, column) => {
    const timedEntries = events
      .filter((e) => e.time && coversDay(e, day))
      .map((e) => {
        const start = timeOf(e)!
        const band = bands.find((b) => start >= b.start && start < b.end)
        const end = band && band.kind !== 'before' && band.kind !== 'after' ? band.end : start + 45
        return { item: e, start, end: Math.max(end, start + 15) }
      })
    const ownEntries = own
      .filter((o) => o.date === day)
      .map((o) => ({ item: { id: o.id, o } as unknown as LayeredEvent, start: minutesOf(o.startTime), end: minutesOf(o.endTime) }))
    const boxes = bands.length > 0 ? layoutDay<LayeredEvent>({ items: timedEntries, own: ownEntries, bands }) : []
    const off = daysOff.includes(weekdayOf(day))
    const picked = pickedId ? boxes.find((b) => b.item?.id === pickedId) : undefined
    return (
      <div key={day} role="gridcell" className={cn('relative border-s border-[rgb(var(--separator))]', off && 'bg-[rgb(var(--background-tertiary)/0.45)]')} style={{ height: gridHeight }}>
        {boxes.map((box) => {
          if (box.kind === 'more') {
            return (
              <button
                key={box.key}
                type="button"
                onClick={() => box.more?.[0] && onSelectEvent(box.more[0])}
                aria-label={t('week.more', { count: box.more?.length ?? 0, n: text.n(box.more?.length ?? 0), names: text.list((box.more ?? []).map((m) => m.title)) })}
                className="absolute h-5.5 min-w-8 rounded-full bg-[rgb(var(--background-secondary))] px-2 text-xs font-semibold leading-5.5 text-[rgb(var(--text-primary))] shadow-popover"
                style={place(box)}
              >
                +{text.n(box.more?.length ?? 0)}
              </button>
            )
          }
          if (box.kind === 'own') {
            const o = (box.item as unknown as { o: OwnPeriod }).o
            const room = o.room ? t('week.room', { room: text.n(o.room) }) : ''
            return (
              <span
                key={box.key}
                data-own-period=""
                aria-label={[o.course, o.section, text.weekday(day, 'long'), `${text.n(periodClockLabel(o.startTime, text.lang))} – ${text.n(periodClockLabel(o.endTime, text.lang))}`, room].filter(Boolean).join(', ')}
                className="absolute box-border flex flex-col gap-px overflow-hidden rounded-[7px] bg-[rgb(var(--background-tertiary))] px-1.5 py-1 text-xs leading-3.75"
                style={place(box)}
              >
                <span className="font-semibold text-[rgb(var(--text-primary))]">{text.n(o.section)}</span>
                {room && <span className="text-[rgb(var(--text-secondary))]">{room}</span>}
              </span>
            )
          }
          const e = box.item!
          return (
            <ItemTile
              key={box.key}
              layer={e.layer}
              title={title(e)}
              lines={[[timeLabel(e)]]}
              exam={e.role === 'exam'}
              picked={e.id === pickedId}
              label={[title(e), dayLabel(day), timeLabel(e), typeOf(e)].filter(Boolean).join(', ')}
              onSelect={() => onSelectEvent(e)}
              className="absolute"
              style={place(box)}
            />
          )
        })}
        {look && picked && (
          <QuickLook
            look={look}
            closeLabel={t('event.close')}
            onClose={onCloseLook}
            className={cn('absolute', column <= 2 ? 'start-[calc(100%+8px)]' : 'end-[calc(100%+8px)]')}
            style={{ top: Math.max(8, Math.min(gridHeight - 320, picked.top - 24)) }}
          />
        )}
        {day === today && nowInGrid && nowTop != null && (
          <span aria-hidden="true" data-now-line="" className="pointer-events-none absolute inset-x-0 z-[4] h-0 border-t-2 border-[rgb(var(--state-danger-fg))]" style={{ top: nowTop }}>
            <i className="absolute -start-[5px] -top-1.5 h-2.5 w-2.5 rounded-full bg-[rgb(var(--state-danger-fg))]" />
          </span>
        )}
      </div>
    )
  })

  return (
    <section aria-label={t('week.title')} className="px-5 pb-6">
      <div className="overflow-x-auto rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))]">
        <div role="grid" aria-label={t('week.title')} className="relative min-w-180">
          <div role="row" className="grid border-b border-[rgb(var(--separator))]" style={{ gridTemplateColumns: columns }}>
            <span role="columnheader" aria-label={t('week.periods')} />
            {week.map((day) => {
              const bs = bsOf(day)
              const off = daysOff.includes(weekdayOf(day))
              return (
                <button
                  key={day}
                  type="button"
                  role="columnheader"
                  aria-current={day === today ? 'date' : undefined}
                  aria-label={dayLabel(day)}
                  onClick={() => onSelectDay(day)}
                  className={cn('flex flex-wrap items-baseline gap-x-1.5 px-2 pb-2 pt-2.5 text-start text-xs text-[rgb(var(--text-secondary))]', off && 'text-[rgb(var(--text-tertiary))]')}
                >
                  <span className="flex items-baseline gap-x-1.5 whitespace-nowrap">
                    <span className={cn(day === today && 'font-semibold text-[rgb(var(--tint-ink))]')}>{text.weekday(day)}</span>
                    <DayNumber today={day === today} picked={day === selected} off={off}>
                      {bs ? text.n(bs.day) : ''}
                    </DayNumber>
                  </span>
                  <small className={cn('whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]', off && 'basis-full')}>
                    {t('week.adShort', { day: text.n(Number(day.slice(8, 10))), month: adMonthShort(Number(day.slice(5, 7)), text.lang) })}
                  </small>
                </button>
              )
            })}
          </div>
          <div role="row" aria-label={t('week.allDay')} className="grid items-start gap-y-[3px] border-b border-[rgb(var(--separator))] py-1" style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${lanes}, auto)` }}>
            <span role="rowheader" className="ps-2 pt-1 text-xs text-[rgb(var(--text-secondary))]" style={{ gridColumn: 1, gridRow: `1 / span ${lanes}` }}>
              {t('week.allDay')}
            </span>
            {week.map((day, i) => (
              <i key={day} aria-hidden="true" className={cn('-my-1 block self-stretch border-s border-[rgb(var(--separator))]', daysOff.includes(weekdayOf(day)) && 'bg-[rgb(var(--background-tertiary)/0.45)]')} style={{ gridColumn: i + 2, gridRow: `1 / span ${lanes}` }} />
            ))}
            {lane?.segments.map((s) => {
              const e = s.item
              return (
                <div key={e.id} className={cn('relative min-w-0 px-0.75', e.id === pickedId ? 'z-30' : 'z-[1]')} style={{ gridColumn: `${s.column + 2} / span ${s.span}`, gridRow: s.lane + 1 }}>
                  <ItemTile
                    bar
                    layer={e.layer}
                    title={title(e)}
                    exam={e.role === 'exam'}
                    picked={e.id === pickedId}
                    label={[title(e), t('week.allDay'), typeOf(e)].join(', ')}
                    onSelect={() => onSelectEvent(e)}
                    className="w-full"
                  />
                  {look && e.id === pickedId && (
                    <QuickLook
                      look={look}
                      closeLabel={t('event.close')}
                      onClose={onCloseLook}
                      className={cn('absolute top-[calc(100%+4px)]', s.column <= 2 ? 'start-0' : 'end-0')}
                    />
                  )}
                </div>
              )
            })}
          </div>
          <div role="row" className="relative grid" style={{ gridTemplateColumns: columns, height: gridHeight }}>
            <div role="rowheader" aria-label={t('week.periods')} className="relative">
              {bands.map((b) => (
                <span key={b.key} className="absolute inset-x-0 flex flex-col items-end overflow-hidden pe-2 pt-1 text-end" style={{ top: b.top, height: b.height }}>
                  {b.unnamed ? (
                    <b className="text-2xs font-semibold leading-3.5 text-[rgb(var(--text-secondary))] tabular-nums">{clock(b.start)}</b>
                  ) : b.kind === 'period' ? (
                    <>
                      <b className="text-2xs font-semibold leading-3.5 text-[rgb(var(--text-secondary))] tabular-nums">{text.n(periodClockLabel(b.startTime!, text.lang))}</b>
                      <i className="text-2xs not-italic leading-3.5 text-[rgb(var(--text-tertiary))]">{t('week.periodN', { n: text.n(b.number!) })}</i>
                    </>
                  ) : (
                    <i className="text-2xs not-italic leading-3.5 text-[rgb(var(--text-tertiary))]">{t(b.kind === 'break' ? 'week.break' : b.kind === 'before' ? 'week.before' : 'week.after')}</i>
                  )}
                </span>
              ))}
              {nowInGrid && nowTop != null && (
                <span data-now-label="" className="absolute inset-x-0 -mt-[7px] pe-2 text-end text-2xs font-semibold leading-3.5 text-[rgb(var(--state-danger-fg))] tabular-nums" style={{ top: nowTop }}>
                  {nowLabel}
                </span>
              )}
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 end-0 start-16">
              {bands.map((b) => (
                <span key={b.key} className={cn('absolute inset-x-0 box-border border-t-[0.5px] border-[rgb(var(--separator))] first:border-t-0', b.kind !== 'period' && 'bg-[rgb(var(--background-tertiary)/0.6)]')} style={{ top: b.top, height: b.height }} />
              ))}
            </div>
            {columnsOut}
          </div>
        </div>
      </div>
    </section>
  )
}
