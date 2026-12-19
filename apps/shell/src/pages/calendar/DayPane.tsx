/**
 * Day (FS-20, shell-calendar-day): the school's day as a timetable wall. One
 * sentence leads, then every class runs down and every period across; a normal
 * lesson is bare paper and only an exception has a shape and a word. Tapping a
 * period head opens that period under the wall. A phone gets the day as a
 * period list with counts, and a teacher's own periods. Rows are virtual.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { minutesOf, periodClockLabel } from '@edforge/date-utils'
import { LoadingState, SkeletonRows, VIRTUAL_FROM, cn, useVirtualRows, virtualPads } from '@edforge/ui'
import type { TimetablePeriodDto } from '@aibrains/shared-types'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { useSchoolTimetable } from '../../hooks/useSchoolTimetable'
import { useTimetableRange } from '../../hooks/useTimetableRange'
import { QuickLook, type QuickLookData } from '../../components/calendar/QuickLook'
import { MARKS, columnsOf, firstName, progressOf, rowsOf, tallyOf, type DayCell, type DayColumn, type DayMark, type DayRow, type Phase } from '../../lib/calendar/dayWall'
import { chooseBell } from '../../lib/calendar/weekLayout'
import { usePageText } from './text'
import { useNowMinutes } from './useNowMinutes'

export interface DayPaneProps {
  schoolId: string
  /** The AD day. */
  day: string
  today: string
  /** The teacher's own periods rather than the whole school's. */
  own: boolean
  query: string
  phone: boolean
  /** Set on a day with no school: its status line replaces the wall. */
  closed?: string
  lookId?: string
  onSelect: (id: string) => void
  onCloseLook: () => void
}

const WASH: Record<Phase, string> = {
  past: 'bg-[rgb(var(--background-tertiary)/0.6)]',
  now: '',
  next: '',
}

const MARK_FILL: Record<DayMark, string> = {
  noTeacher: 'bg-[rgb(var(--state-danger-mark))] text-[rgb(var(--text-on-accent))]',
  notMarked: 'bg-[rgb(var(--state-warning-mark))] text-[rgb(var(--text-primary))]',
  cover: 'bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]',
}

const MARK_SQUARE: Record<DayMark, string> = {
  noTeacher: 'bg-[rgb(var(--state-danger-mark))]',
  notMarked: 'bg-[rgb(var(--state-warning-mark))]',
  cover: 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]',
}

const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
const cellId = (p: TimetablePeriodDto) => `${p.sectionId}:${p.classPeriodId}`
const ROW = 30
const GROUP_GAP = 8

function Square({ mark }: { mark: DayMark }) {
  return <i aria-hidden="true" className={cn('inline-block h-3 w-3 shrink-0 rounded-sm', MARK_SQUARE[mark])} />
}

export default function DayPane(props: DayPaneProps) {
  const { schoolId, day, today, own, query, phone, closed, lookId, onSelect, onCloseLook } = props
  const text = usePageText()
  const { t } = text
  const now = useNowMinutes(day === today)
  const bellRead = useClassPeriods(schoolId, !closed)
  const school = useSchoolTimetable(schoolId, day, !own && !closed)
  const mine = useTimetableRange(schoolId, { from: day, to: day, scope: 'me' }, own && !closed)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = school
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const bell = useMemo(() => chooseBell(bellRead.data?.items ?? []), [bellRead.data])
  const periods = useMemo<TimetablePeriodDto[]>(
    () => (own ? mine.items.filter((m) => m.date === day) : school.periods),
    [own, mine.items, school.periods, day],
  )
  const columns = useMemo(() => columnsOf(bell, periods, day, today, now), [bell, periods, day, today, now])
  const rows = useMemo(() => rowsOf(periods, columns, query), [periods, columns, query])
  const tally = useMemo(() => tallyOf(rows, columns), [rows, columns])
  const lessons = columns.filter((c) => !c.isBreak)
  const [opened, setOpened] = useState<string | null>(null)
  const openId = opened ?? lessons.find((c) => c.phase === 'now')?.id ?? lessons[0]?.id
  const open = lessons.find((c) => c.id === openId)

  const read = own ? mine : school
  if (closed) return <p className="m-0 px-5 py-4 text-base text-[rgb(var(--text-secondary))] phone:px-0">{closed}</p>
  if (read.isLoading || bellRead.isLoading) {
    return (
      <LoadingState label={t('loading')} size="page" aria-label={t('loading')}>
        <SkeletonRows rows={9} />
      </LoadingState>
    )
  }
  if (read.isError) {
    return (
      <div role="alert" className="mx-4 my-2 flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--state-danger-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
        <span>{t('error.title')}</span>
        <button type="button" onClick={() => void read.refetch()} className="min-h-11 rounded-lg px-2 font-semibold">
          {t('error.retry')}
        </button>
      </div>
    )
  }

  const clock = (time: string) => text.n(periodClockLabel(time, text.lang))
  const gradeOf = (name: string) => (/\d/.test(name) ? t('day.grade', { name: text.n(name) }) : name)
  const wordOf = (c: DayCell) => {
    const p = c.period
    const sub = firstName(p.cover?.substituteName)
    return c.mark === 'noTeacher' ? t('day.word.noTeacher') : c.mark === 'notMarked' ? t('day.word.notMarked') : sub ? t('day.word.cover', { name: sub }) : t('day.word.covered')
  }
  const sayOf = (c: DayCell) => {
    const p = c.period
    if (c.mark === 'noTeacher') return t('day.say.noTeacher')
    if (c.mark === 'notMarked') return t('day.say.notMarked')
    const absent = p.staff.find((s) => s.staffId === p.cover?.absentStaffId)?.name
    return absent ? t('day.say.cover', { name: absent }) : t('day.word.covered')
  }
  const whoOf = (c: DayCell) => {
    const p = c.period
    if (c.mark === 'noTeacher') return p.coverNeeded?.absentName ? t('day.who.leave', { name: p.coverNeeded.absentName }) : t('day.who.unassigned')
    const names = p.staff.filter((s) => s.role !== 'staff').map((s) => s.name).filter(Boolean)
    if (c.mark === 'cover') return t('day.who.covering', { name: p.cover?.substituteName ?? names.join(', ') })
    return names.join(', ')
  }
  const columnOf = (id: string) => columns.find((c) => c.id === id)!

  let look: QuickLookData | null = null
  let lookCell: DayCell | undefined
  if (lookId) {
    for (const r of rows) {
      const c = [...r.cells.values()].find((x) => cellId(x.period) === lookId)
      if (c) lookCell = c
    }
  }
  if (lookCell) {
    const p = lookCell.period
    const col = columnOf(p.classPeriodId)
    const teachers = p.staff.filter((s) => s.role !== 'staff').map((s) => s.name).filter(Boolean)
    look = {
      layer: 'events',
      type: t('day.type'),
      title: [gradeOf(p.sectionName), p.courseName].filter(Boolean).join(' · '),
      when: `${text.weekday(day, 'long')} ${text.bsDay(day, false)}`,
      whenDetail: [text.adDay(day), t('day.span', { from: clock(col.startTime), to: clock(col.endTime) }), t('week.periodN', { n: text.n(col.number) })].join(' · '),
      facts: [
        { label: t('day.fact.teacher'), value: teachers.length > 0 ? teachers.join(', ') : t('day.fact.noOne') },
        ...(p.room ? [{ label: t('day.fact.room'), value: text.n(p.room) }] : []),
        ...(p.attendanceTaken != null ? [{ label: t('day.fact.attendance'), value: p.attendanceTaken ? t('day.fact.marked') : t('day.say.notMarked') }] : []),
      ],
    }
  }

  const q = query.trim()
  const lead = (
    <p className="m-0 flex flex-wrap items-center gap-x-5 gap-y-1 px-4 pb-3 pt-4 text-sm font-semibold text-[rgb(var(--text-primary))]">
      {q ? (
        <>
          <span>{t('day.find', { query: q.charAt(0).toUpperCase() + q.slice(1), count: tally.hits, n: text.n(tally.hits) })}</span>
          {open?.phase === 'now' && <span className="font-normal text-[rgb(var(--text-secondary))]">{t('day.findNow', { n: text.n(tally.hitsNow), p: text.n(open.number) })}</span>}
        </>
      ) : (
        <>
          {MARKS.filter((m) => tally.total[m] > 0).map((m) => (
            <span key={m} className="inline-flex items-center gap-2">
              <Square mark={m} />
              {t(`day.lead.${m}`, { count: tally.total[m], n: text.n(tally.total[m]) })}
            </span>
          ))}
          <span className="font-normal text-[rgb(var(--text-secondary))]">{MARKS.some((m) => tally.total[m] > 0) ? t('day.lead.rest') : t('day.lead.all')}</span>
        </>
      )}
    </p>
  )

  if (rows.length === 0) return <p className="m-0 px-5 py-4 text-base text-[rgb(var(--text-secondary))] phone:px-0">{t('day.nothing')}</p>

  return (
    <section aria-label={own ? t('day.ownLabel') : t('day.wallLabel')} className="px-5 pb-6 phone:px-0">
      <div className="rounded-2xl border border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))]">
        {!own && lead}
        {own ? (
          <OwnDay columns={columns} rows={rows} clock={clock} text={text} gradeOf={gradeOf} />
        ) : phone ? (
          <PeriodList now={now} all={columns} tally={tally} openId={openId} onOpen={(id) => setOpened(openId === id ? '' : id)} clock={clock} text={text}>
            {(c) => open && open.id === c.id && <PeriodDetail column={open} rows={rows} tally={tally} gradeOf={gradeOf} sayOf={sayOf} whoOf={whoOf} clock={clock} text={text} onSelect={onSelect} query={q} bare />}
          </PeriodList>
        ) : (
          <Wall columns={columns} rows={rows} count={rows.length} openId={openId} onOpen={(id) => setOpened(openId === id ? '' : id)} now={now} look={look} lookId={lookId} wordOf={wordOf} clock={clock} text={text} gradeOf={gradeOf} onSelect={onSelect} onCloseLook={onCloseLook} dim={!!q} />
        )}
      </div>
      {!phone && !own && open && (
        <div className="mt-4">
          <PeriodDetail column={open} rows={rows} tally={tally} gradeOf={gradeOf} sayOf={sayOf} whoOf={whoOf} clock={clock} text={text} onSelect={onSelect} query={q} />
        </div>
      )}
      {(phone || own) && <QuickLook sheet look={look} closeLabel={t('event.close')} onClose={onCloseLook} />}
    </section>
  )
}

type Text = ReturnType<typeof usePageText>

interface WallProps {
  columns: readonly DayColumn[]
  rows: readonly DayRow[]
  count: number
  openId?: string
  onOpen: (id: string) => void
  now: number | null
  look: QuickLookData | null
  lookId?: string
  wordOf: (c: DayCell) => string
  clock: (time: string) => string
  text: Text
  gradeOf: (name: string) => string
  onSelect: (id: string) => void
  onCloseLook: () => void
  dim: boolean
}

function Wall({ columns, rows, count, openId, onOpen, now, look, lookId, wordOf, clock, text, gradeOf, onSelect, onCloseLook, dim }: WallProps) {
  const { t } = text
  const anchor = useRef<HTMLDivElement>(null)
  const v = useVirtualRows({ count, estimate: (i) => ROW + (rows[i]?.first ? GROUP_GAP : 0), anchor, enabled: count >= VIRTUAL_FROM })
  const drawn = v ? v.getVirtualItems().map((i) => i.index) : rows.map((_, i) => i)
  const pads = v ? virtualPads(v) : { before: 0, after: 0 }
  // allow-presentation-style: the grid's tracks follow the bell: a wide track per period, a thin one per break
  const template = { gridTemplateColumns: `76px ${columns.map((c) => (c.isBreak ? '36px' : 'minmax(0,1fr)')).join(' ')}`, columnGap: 4 }
  const nowColumn = columns.find((c) => c.phase === 'now')
  return (
    <div role="grid" aria-rowcount={count + 1} aria-colcount={columns.length + 1} className="relative px-5 pb-4">
      <div role="row" className="sticky top-0 z-10 grid border-b border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] pt-4" style={template}>
        <span role="columnheader" className="self-end pb-2 text-xs font-semibold text-[rgb(var(--text-primary))]">
          {t('day.class')} <i className="font-normal not-italic text-[rgb(var(--text-tertiary))]">{text.n(count)}</i>
        </span>
        {columns.map((c) =>
          c.isBreak ? (
            <span key={c.id} role="columnheader" className="self-end pb-2 text-2xs text-[rgb(var(--text-tertiary))]">
              {t('week.break')}
            </span>
          ) : (
            <button
              key={c.id}
              type="button"
              role="columnheader"
              aria-expanded={openId === c.id}
              aria-label={[t('week.periodN', { n: text.n(c.number) }), t('day.span', { from: clock(c.startTime), to: clock(c.endTime) }), c.phase === 'now' ? t('day.now') : ''].filter(Boolean).join(', ')}
              onClick={() => onOpen(c.id)}
              className={cn('relative flex min-h-11 flex-col items-start rounded-lg px-1.5 py-1 text-start', c.phase === 'now' ? 'bg-[rgb(var(--background-tertiary))]' : openId === c.id && 'bg-[rgb(var(--background-tertiary)/0.5)]')}
            >
              <b className="text-xs font-semibold text-[rgb(var(--text-primary))] tabular-nums">{clock(c.startTime)}</b>
              <i className="text-2xs not-italic text-[rgb(var(--text-secondary))]">{c.name || t('week.periodN', { n: text.n(c.number) })}</i>
              {c.id === nowColumn?.id && now != null && (
                <i aria-hidden="true" className="absolute bottom-0 h-1.5 w-0.5 bg-[rgb(var(--state-danger-fg))]" style={{ insetInlineStart: `${progressOf(now, c.startTime, c.endTime) * 100}%` }} />
              )}
              {c.id === nowColumn?.id && now != null && (
                <em className="text-2xs font-semibold not-italic text-[rgb(var(--state-danger-fg))] tabular-nums">{clock(clockOf(now))}</em>
              )}
            </button>
          ),
        )}
      </div>
      <div ref={anchor}>
        {pads.before > 0 && <div style={{ height: pads.before }} />}
        {drawn.map((i) => {
          const row = rows[i]!
          return (
            <div
              key={row.sectionId}
              ref={v?.measureElement}
              data-index={i}
              role="row"
              aria-rowindex={i + 2}
              className={cn('grid items-center', row.first && 'mt-2 border-t border-[rgb(var(--separator))]')}
              style={template}
            >
              <span role="rowheader" className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                {text.n(row.name)}
              </span>
              {columns.map((c, ci) => {
                const cell = c.isBreak ? undefined : row.cells.get(c.id)
                const id = cell && cellId(cell.period)
                const speaks = cell && (cell.mark || cell.hit)
                return (
                  <div key={c.id} role="gridcell" className={cn('relative flex h-7.5 items-center', c.isBreak ? 'bg-[rgb(var(--background-tertiary)/0.8)]' : WASH[c.phase])}>
                    {c.phase === 'now' && now != null && (
                      <i aria-hidden="true" className="absolute inset-y-0 start-0 bg-[rgb(var(--background-tertiary))]" style={{ width: `${progressOf(now, c.startTime, c.endTime) * 100}%` }} />
                    )}
                    {cell && speaks && (
                      <button
                        type="button"
                        aria-label={[t('week.periodN', { n: text.n(c.number) }), gradeOf(row.name), cell.mark ? wordOf(cell) : firstName(cell.period.staff[0]?.name)].filter(Boolean).join(', ')}
                        onClick={() => onSelect(id!)}
                        className={cn(
                          'relative flex h-6.5 w-full min-w-0 items-center overflow-hidden whitespace-nowrap rounded-md px-1.5 text-xs font-semibold',
                          cell.hit ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]' : MARK_FILL[cell.mark!],
                          dim && !cell.hit && 'opacity-40',
                          id === lookId && 'outline-2 outline-offset-1 outline-[rgb(var(--tint))]',
                        )}
                      >
                        {cell.hit ? firstName(cell.period.staff.find((s) => s.role !== 'staff')?.name) || text.n(cell.period.courseName ?? '') : wordOf(cell)}
                      </button>
                    )}
                    {cell && id === lookId && look && (
                      <QuickLook look={look} closeLabel={t('event.close')} onClose={onCloseLook} className={cn('absolute top-0', ci < columns.length / 2 ? 'start-[calc(100%+8px)]' : 'end-[calc(100%+8px)]')} />
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
        {pads.after > 0 && <div style={{ height: pads.after }} />}
      </div>
    </div>
  )
}

interface DetailProps {
  column: DayColumn
  rows: readonly DayRow[]
  tally: ReturnType<typeof tallyOf>
  gradeOf: (name: string) => string
  sayOf: (c: DayCell) => string
  whoOf: (c: DayCell) => string
  clock: (time: string) => string
  text: Text
  onSelect: (id: string) => void
  query: string
  /** Phone: the period's row above already names it. */
  bare?: boolean
}

const SHOWN_REST = 16

function PeriodDetail({ column, rows, gradeOf, sayOf, whoOf, clock, text, onSelect, query, bare }: DetailProps) {
  const { t } = text
  const cells = rows.flatMap((r) => {
    const cell = r.cells.get(column.id)
    return cell ? [{ row: r, cell }] : []
  })
  const shown = query ? cells.filter((x) => x.cell.hit) : cells
  const exceptions = shown.filter((x) => x.cell.mark).sort((a, b) => Number(b.cell.mark === 'noTeacher') - Number(a.cell.mark === 'noTeacher'))
  const rest = shown.filter((x) => !x.cell.mark)
  const capped = rest.length > 30
  const list = capped ? rest.slice(0, SHOWN_REST) : rest
  return (
    <section aria-labelledby={bare ? undefined : `day-pd-${column.id}`} className="flex flex-col gap-2 px-4 py-3">
      {!bare && <h2 id={`day-pd-${column.id}`} className="m-0 flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-[rgb(var(--text-primary))]">
        {t('week.periodN', { n: text.n(column.number) })}
        {column.phase === 'now' && <span className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{t('day.now')}</span>}
        <span className="text-sm font-normal text-[rgb(var(--text-secondary))]">
          {t('day.span', { from: clock(column.startTime), to: clock(column.endTime) })} · {t('day.classes', { count: shown.length, n: text.n(shown.length) })}
        </span>
      </h2>}
      {exceptions.map(({ row, cell }) => (
        <button
          key={row.sectionId}
          type="button"
          onClick={() => onSelect(cellId(cell.period))}
          className="grid min-h-11 w-full grid-cols-[auto_1fr] items-center gap-x-3 rounded-xl bg-[rgb(var(--background-tertiary)/0.6)] px-3 py-2 text-start text-sm"
        >
          <Square mark={cell.mark!} />
          <b className="text-[rgb(var(--text-primary))]">{gradeOf(row.name)}</b>
          <span className="col-start-2 min-w-0 text-[rgb(var(--text-secondary))]">{[cell.period.courseName, whoOf(cell)].filter(Boolean).join(' · ')}</span>
          <em className={cn('col-start-2 font-semibold not-italic', cell.mark === 'noTeacher' ? 'text-[rgb(var(--state-danger-fg))]' : cell.mark === 'notMarked' ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-primary))]')}>{sayOf(cell)}</em>
        </button>
      ))}
      {rest.length > 0 && (
        <>
          <p className="m-0 mt-1 text-sm font-semibold text-[rgb(var(--text-primary))]">
            {exceptions.length > 0 ? t(column.phase === 'past' ? 'day.detail.restPast' : 'day.detail.restNext', { count: rest.length, n: text.n(rest.length) }) : t('day.classes', { count: rest.length, n: text.n(rest.length) })}
          </p>
          <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-4 gap-y-1 p-0 text-sm">
            {list.map(({ row, cell }) => (
              <li key={row.sectionId} className="flex gap-3">
                <b className="w-16 shrink-0 text-[rgb(var(--text-primary))]">{text.n(row.name)}</b>
                <span className="text-[rgb(var(--text-secondary))]">{[cell.period.courseName, firstName(cell.period.staff.find((s) => s.role !== 'staff')?.name)].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
          {capped && <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">{t('day.detail.foot', { shown: text.n(SHOWN_REST), n: text.n(rest.length) })}</p>}
        </>
      )}
    </section>
  )
}

interface ListProps {
  now: number | null
  all: readonly DayColumn[]
  tally: ReturnType<typeof tallyOf>
  openId?: string
  onOpen: (id: string) => void
  clock: (time: string) => string
  text: Text
  children: (c: DayColumn) => ReactNode
}

function PeriodList({ now, all, tally, openId, onOpen, clock, text, children }: ListProps) {
  const { t } = text
  return (
    <ol aria-label={t('day.listLabel')} className="m-0 list-none border-t border-[rgb(var(--separator))] p-0">
      {all.map((c) => {
        if (c.isBreak) {
          return (
            <li key={c.id} className="flex gap-4 border-b border-[rgb(var(--separator))] px-4 py-3 text-sm text-[rgb(var(--text-tertiary))] last:border-b-0">
              <span className="w-20 shrink-0">{clock(c.startTime)}</span>
              {t('week.break')}
            </li>
          )
        }
        const slot = tally.per.get(c.id)!
        const marks = MARKS.filter((m) => slot[m] > 0)
        return (
          <li key={c.id} className="border-b border-[rgb(var(--separator))] last:border-b-0">
            <button type="button" aria-expanded={openId === c.id} onClick={() => onOpen(c.id)} className="flex min-h-14 w-full items-start gap-4 px-4 py-3 text-start">
              <span className="flex w-20 shrink-0 flex-col text-sm">
                <b className={cn('font-semibold tabular-nums', c.phase === 'past' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--text-primary))]')}>{clock(c.startTime)}</b>
                <i className="not-italic text-[rgb(var(--text-secondary))]">{t('week.periodN', { n: text.n(c.number) })}</i>
                {c.phase === 'now' && <em className="font-semibold not-italic text-[rgb(var(--state-danger-fg))] tabular-nums">{now == null ? t('day.now') : clock(clockOf(now))}</em>}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-[rgb(var(--text-primary))]">
                {marks.length > 0 ? (
                  marks.map((m) => (
                    <span key={m} className="inline-flex items-center gap-2 font-semibold">
                      <Square mark={m} />
                      {t(`day.count.${m}`, { n: text.n(slot[m]) })}
                    </span>
                  ))
                ) : (
                  <span className="text-[rgb(var(--text-secondary))]">{t(c.phase === 'past' ? 'day.count.allPast' : 'day.count.allNext', { n: text.n(slot.n) })}</span>
                )}
              </span>
            </button>
            {children(c)}
          </li>
        )
      })}
    </ol>
  )
}

interface OwnProps {
  columns: readonly DayColumn[]
  rows: readonly DayRow[]
  clock: (time: string) => string
  text: Text
  gradeOf: (name: string) => string
}

function OwnDay({ columns, rows, clock, text, gradeOf }: OwnProps) {
  const { t } = text
  return (
    <ol aria-label={t('day.ownLabel')} className="m-0 list-none border-t border-[rgb(var(--separator))] p-0">
      {columns.map((c) => {
        const lesson = c.isBreak ? undefined : rows.map((r) => r.cells.get(c.id)).find(Boolean)
        const section = lesson && rows.find((r) => r.cells.get(c.id) === lesson)!.name
        const unmarked = lesson?.period.attendanceTaken === false && c.phase === 'past'
        return (
          <li key={c.id} className={cn('flex gap-4 border-b border-[rgb(var(--separator))] px-4 py-3 text-sm last:border-b-0', c.phase === 'now' && 'bg-[rgb(var(--background-tertiary))]', !lesson && 'text-[rgb(var(--text-tertiary))]')}>
            <span className="flex w-20 shrink-0 flex-col">
              <b className="font-semibold tabular-nums">{clock(c.startTime)}</b>
              <i className="not-italic">{c.isBreak ? t('week.break') : t('week.periodN', { n: text.n(c.number) })}</i>
            </span>
            {c.isBreak && <span className="flex flex-1 items-center text-[rgb(var(--text-secondary))]">{t('day.minutes', { n: text.n(minutesOf(c.endTime) - minutesOf(c.startTime)) })}</span>}
            {!c.isBreak && (
              <span className="flex min-w-0 flex-1 flex-col text-[rgb(var(--text-primary))]">
                <b className="font-semibold">{lesson ? [lesson.period.courseName, gradeOf(section!)].filter(Boolean).join(', ') : t('day.free')}</b>
                <span className="text-[rgb(var(--text-secondary))]">{lesson ? (lesson.period.room ? t('week.room', { room: text.n(lesson.period.room) }) : '') : t('day.noClass')}</span>
              </span>
            )}
            {unmarked && <em className="font-semibold not-italic text-[rgb(var(--state-warning-fg))]">{t('day.word.notMarked')}</em>}
          </li>
        )
      })}
    </ol>
  )
}
