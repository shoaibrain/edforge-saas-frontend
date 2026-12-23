import { useId, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import type { ClassWall, LessonMarkType, OpenPeriod, WallCell, WallLine, WallPeriod, WallRow } from '../engine'
import { LessonSwatch } from './SchoolDayView'

export interface ClassWallViewWords {
  class: string
  now: string
  classes: (count: number) => string
  span: (from: string, to: string) => string
  /** Under a sheet too long to show whole. */
  showing: (shown: number, count: number) => string
}

export const CLASS_WALL_VIEW_WORDS: ClassWallViewWords = {
  class: 'Class',
  now: 'Now',
  classes: (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'class' : 'classes'}`,
  span: (from, to) => `${from} to ${to}`,
  showing: (shown, n) => `Showing ${shown} of ${n.toLocaleString('en-US')}. Type a class, teacher or room above to narrow it.`,
}

export interface ClassWallViewProps {
  /** "Today, every class in every period", for a screen reader. */
  label: string
  /** Built by `classWall`. */
  wall: ClassWall
  /** The period opened under the wall, built by `openPeriod`. */
  open?: OpenPeriod
  /** A period's head was tapped; the open one's closes it. */
  onOpen: (period: string | undefined) => void
  /** Minutes from midnight; absent for a day that isn't today. */
  now?: number
  selected?: string
  onSelect?: (id: string) => void
  /** The quick look of the selected lesson (`QuickLookPopover`), placed beside it. A phone uses the sheet instead. */
  look?: ReactNode
  formatTime: (minute: number) => string
  words?: ClassWallViewWords
  className?: string
}

const LABEL = 76
const BREAK = 36
const GAP = 4
const ROW = 30
const GROUP = 8
const LOOK_WIDTH = 336
const LOOK_ROOM = 420

const HAIR = 'border-separator'
const KEY = 'm-0 flex flex-wrap items-center gap-x-4.5 gap-y-1.5 text-sm leading-5 text-text-secondary phone:gap-x-3.5 phone:gap-y-1 phone:text-phone-footnote phone:leading-4.5'

/** Every class down, every period across (CL-4). Goes in a `CalendarPane`. */
export function ClassWallView({ label, wall, open, onOpen, now, selected, onSelect, look, formatTime, words = CLASS_WALL_VIEW_WORDS, className }: ClassWallViewProps) {
  // allow-presentation-style: the columns follow the school's own bell, which only the data knows
  const columns: CSSProperties = { gridTemplateColumns: `${LABEL}px ${wall.periods.map((period) => (period.isBreak ? `${BREAK}px` : 'minmax(0, 1fr)')).join(' ')}` }
  const finding = wall.found !== undefined
  return (
    <div className={cn('text-text-primary', className)}>
      <section aria-label={label} className={cn('border-b-[0.5px] px-5 pb-5 pt-4.5', HAIR)}>
        <Key wall={wall} className="mb-4" />
        <div role="table" aria-label={label} aria-rowcount={wall.rows.length + 1} aria-colcount={wall.periods.length + 1} className="relative">
          <div role="row" style={columns} className={cn('sticky top-[calc(var(--ef-bar-h,0px)+var(--ef-cal-bar-h,0px))] z-[3] mb-1 grid items-stretch gap-x-1 border-b-[0.5px] bg-background-secondary pb-1.5 pt-2', HAIR)}>
            <span role="columnheader" className="flex min-w-0 items-end gap-1.5 pr-2 text-xs leading-4 tabular-nums">
              <b className="font-semibold text-text-secondary">{words.class}</b>
              <span className="text-text-tertiary">{wall.rows.length.toLocaleString('en-US')}</span>
            </span>
            {wall.periods.map((period) => (
              <Head key={period.id} period={period} open={open?.period.id === period.id} onOpen={onOpen} now={now} formatTime={formatTime} words={words} />
            ))}
          </div>
          <div className="relative">
            <div aria-hidden="true" style={columns} className="pointer-events-none absolute inset-0 grid gap-x-1">
              <i />
              {wall.periods.map((period) =>
                period.isBreak ? (
                  <i key={period.id} className="rounded bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_70%,transparent)]" />
                ) : (
                  <i key={period.id} className="relative border-l-[0.5px] border-[color-mix(in_srgb,rgb(var(--separator))_70%,transparent)]">
                    <i style={{ width: `${period.through * 100}%` }} className="absolute inset-y-0 left-0 bg-[color-mix(in_srgb,rgb(var(--text-tertiary))_9%,transparent)]" />
                  </i>
                ),
              )}
            </div>
            <div className="flex flex-col">
              {wall.rows.map((row, i) => (
                <Row key={row.id} row={row} index={i} columns={columns} finding={finding} selected={selected} onSelect={onSelect} />
              ))}
            </div>
            {look && selected !== undefined && <Beside wall={wall} selected={selected}>{look}</Beside>}
          </div>
        </div>
      </section>
      {open && <Detail open={open} selected={selected} onSelect={onSelect} formatTime={formatTime} words={words} heading />}
    </div>
  )
}

export type PhoneClassWallProps = Omit<ClassWallViewProps, 'look'>

/** The same day on a phone: its periods with what isn't as planned, the open one's classes under its row. Goes in a `CalendarPane`. */
export function PhoneClassWall({ label, wall, open, onOpen, now, selected, onSelect, formatTime, words = CLASS_WALL_VIEW_WORDS, className }: PhoneClassWallProps) {
  return (
    <section aria-label={label} className={cn('px-3 pb-4 pt-3.5 text-text-primary', className)}>
      <Key wall={wall} className="mb-4" />
      <ol className="-mx-3 my-0 list-none p-0">
        {wall.periods.map((period) => {
          const on = open?.period.id === period.id
          const Chevron = on ? ChevronDown : ChevronRight
          const time = (
            <span className={cn('flex w-18.5 flex-none flex-col', (period.state === 'past' || period.isBreak) && 'text-text-tertiary')}>
              <b className="whitespace-nowrap text-sm font-semibold leading-4.75 tabular-nums">{formatTime(period.start)}</b>
              <span className={cn('whitespace-nowrap text-xs leading-4', period.state !== 'past' && !period.isBreak && 'text-text-secondary')}>{period.name}</span>
              {period.state === 'now' && !period.isBreak && now !== undefined && <span className="text-xs font-bold leading-4 tabular-nums text-state-danger-fg">{formatTime(now)}</span>}
            </span>
          )
          if (period.isBreak) {
            return (
              <li key={period.id} className={cn('flex min-h-10 items-center gap-3 border-t-[0.5px] px-3 py-1.5', HAIR)}>
                {time}
                <span className="text-sm leading-4.75 text-text-secondary">{period.quiet}</span>
              </li>
            )
          }
          return (
            <li key={period.id} className={cn('border-t-[0.5px]', HAIR)}>
              <button
                type="button"
                aria-expanded={on}
                onClick={() => onOpen(on ? undefined : period.id)}
                className={cn('box-border flex min-h-14 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-2.5 text-left', focusRing, 'focus-visible:ring-inset')}
              >
                {time}
                <span className="flex min-w-0 flex-1 flex-col gap-0.75 text-sm leading-4.75">
                  {period.counts.length > 0
                    ? period.counts.map((each) => (
                        <span key={each.words} className="inline-flex items-center gap-2 font-semibold">
                          <KeySwatch type={each.type} />
                          {each.words}
                        </span>
                      ))
                    : <span className="text-text-secondary">{period.quiet}</span>}
                </span>
                <Chevron aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" strokeWidth={1.75} />
              </button>
              {on && <Detail open={open} selected={selected} onSelect={onSelect} formatTime={formatTime} words={words} />}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function KeySwatch({ type }: { type: LessonMarkType }) {
  return <LessonSwatch type={type} className={cn('h-3.5 w-3.5 rounded', type === 'covered' && 'shadow-[inset_0_0_0_1.5px_rgb(var(--text-primary))]', type === 'away' && 'justify-center before:h-1.25 before:w-1.25')} />
}

function Key({ wall, className }: { wall: ClassWall; className?: string }) {
  const { found, tally } = wall
  return (
    <p className={cn(KEY, className)}>
      {found ? (
        <>
          <span className="inline-flex items-center gap-1.75">
            <span aria-hidden="true" className="h-3.5 w-3.5 flex-none rounded bg-tint-soft shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]" />
            <b className="font-semibold text-text-primary">{found.words}</b>
          </span>
          {found.now && <span>{found.now}</span>}
        </>
      ) : (
        tally.map((each) =>
          each.type ? (
            <span key={each.words} className="inline-flex items-center gap-1.75">
              <KeySwatch type={each.type} />
              <b className="font-semibold text-text-primary">{each.words}</b>
            </span>
          ) : (
            <span key={each.words}>{each.words}</span>
          ),
        )
      )}
    </p>
  )
}

function Head({ period, open, onOpen, now, formatTime, words }: { period: WallPeriod; open: boolean; words: ClassWallViewWords } & Pick<ClassWallViewProps, 'onOpen' | 'now' | 'formatTime'>) {
  if (period.isBreak) {
    return (
      <span role="columnheader" className="flex items-end justify-center text-xs leading-3.75 text-text-tertiary">
        {period.name}
      </span>
    )
  }
  const current = period.state === 'now'
  const past = period.state === 'past'
  return (
    <span role="columnheader" className="relative flex min-w-0">
      <button
        type="button"
        aria-expanded={open}
        aria-label={[period.name, words.span(formatTime(period.start), formatTime(period.end)), current && words.now.toLowerCase()].filter(Boolean).join(', ')}
        onClick={() => onOpen(open ? undefined : period.id)}
        className={cn('group flex min-w-0 flex-1 cursor-pointer flex-col items-start justify-end rounded-lg border-0 px-1.5 py-0.5 text-left', open ? 'bg-background-tertiary' : 'bg-transparent', past && 'text-text-tertiary', focusRing)}
      >
        <b className="whitespace-nowrap text-phone-footnote font-semibold leading-4.5 tabular-nums group-hover:text-tint-ink">{formatTime(period.start)}</b>
        <span className={cn('whitespace-nowrap text-xs leading-4', !past && 'text-text-secondary')}>{period.name}</span>
        {current && now !== undefined && <span className="text-xs font-bold leading-4 tabular-nums text-state-danger-fg">{formatTime(now)}</span>}
      </button>
      {current && <i aria-hidden="true" data-now="" style={{ left: `${period.through * 100}%` }} className="pointer-events-none absolute -bottom-1.75 z-[2] -ml-px h-2.5 w-0.5 rounded-[1px] bg-state-danger-fg" />}
    </span>
  )
}

const CELL: Record<LessonMarkType, string> = {
  noTeacher: 'bg-state-danger-mark text-on-state-danger-mark',
  notMarked: 'bg-state-warning-mark text-on-state-warning-mark',
  covered: 'shadow-[inset_0_0_0_2px_rgb(var(--text-primary))]',
  away: "shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] before:mr-1.5 before:h-1.5 before:w-1.5 before:flex-none before:rounded-full before:bg-text-primary before:content-['']",
}

interface RowProps extends Pick<ClassWallViewProps, 'selected' | 'onSelect'> {
  row: WallRow
  index: number
  columns: CSSProperties
  finding: boolean
}

function Row({ row, index, columns, finding, selected, onSelect }: RowProps) {
  return (
    <div
      role="row"
      aria-rowindex={index + 2}
      aria-label={row.said}
      style={columns}
      className={cn('relative mb-1 grid h-6.5 gap-x-1', row.first && cn("mt-2 before:absolute before:inset-x-0 before:-top-1.25 before:border-t-[0.5px] before:content-['']", 'before:border-separator'))}
    >
      <b role="rowheader" className="flex min-w-0 items-center whitespace-nowrap pr-2 text-phone-footnote font-semibold leading-4.5 tabular-nums">
        {row.label}
      </b>
      {row.cells.map((cell) => (
        <Cell key={cell.id} cell={cell} finding={finding} on={cell.id === selected} onSelect={onSelect} />
      ))}
    </div>
  )
}

function Cell({ cell, finding, on, onSelect }: { cell: WallCell; finding: boolean; on: boolean } & Pick<ClassWallViewProps, 'onSelect'>) {
  return (
    <span role="cell" aria-colindex={cell.column + 2} style={{ gridColumn: cell.column + 2 }} className="flex min-w-0">
      <button
        type="button"
        data-item={cell.id}
        aria-label={cell.label}
        aria-expanded={onSelect ? on : undefined}
        onClick={() => onSelect?.(cell.id)}
        className={cn(
          'box-border flex h-6.5 min-w-0 flex-1 cursor-pointer items-center rounded-md border-0 bg-transparent px-1.75 text-left text-xs font-semibold leading-3.75',
          cell.found ? 'bg-tint-soft text-tint-ink shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]' : cell.mark && CELL[cell.mark],
          finding && !cell.found && 'opacity-35',
          focusRing,
          on && 'outline-2 outline-offset-2 outline-tint',
        )}
      >
        <span className="truncate">{cell.text}</span>
      </button>
    </span>
  )
}

/** Beside its lesson, on the side with more room, and never past the wall's foot. */
function Beside({ wall, selected, children }: { wall: ClassWall; selected: string; children: ReactNode }) {
  const at = wall.rows.findIndex((row) => row.cells.some((cell) => cell.id === selected))
  const cell = wall.rows[at]?.cells.find((each) => each.id === selected)
  if (!cell) return null
  const top = at * ROW + wall.rows.slice(0, at + 1).filter((row) => row.first).length * GROUP
  const breaks = wall.periods.filter((period) => period.isBreak).length
  const lessons = wall.periods.length - breaks
  const right = cell.column < wall.periods.length / 2
  const before = wall.periods.slice(0, right ? cell.column + 1 : cell.column)
  const breaksBefore = before.filter((period) => period.isBreak).length
  const lessonsBefore = before.length - breaksBefore
  const fixed = LABEL + GAP + breaksBefore * BREAK + (before.length - (right ? 1 : 0)) * GAP
  const width = `(100% - ${LABEL + breaks * BREAK + wall.periods.length * GAP}px) / ${lessons}`
  return (
    <div
      style={{ left: `calc(${fixed}px + ${width} * ${lessonsBefore} ${right ? '+ 8px' : `- ${LOOK_WIDTH + 8}px`})`, top: `clamp(0px, ${top - 200}px, max(0px, 100% - ${LOOK_ROOM}px))` }}
      className="absolute z-[4]"
    >
      {children}
    </div>
  )
}

/** Past this many classes the sheet is a sample, and Find is the way to the rest. */
const SHEET = 40
const SAMPLE = 16
const WHAT: Partial<Record<LessonMarkType, string>> = { noTeacher: 'text-state-danger-fg', notMarked: 'text-state-warning-fg' }

interface DetailProps extends Pick<ClassWallViewProps, 'selected' | 'onSelect' | 'formatTime'> {
  open: OpenPeriod
  words: ClassWallViewWords
  heading?: boolean
}

function Detail({ open, selected, onSelect, formatTime, words, heading }: DetailProps) {
  const id = useId()
  const { period, exceptions, rest } = open
  const shown = rest.length > SHEET ? rest.slice(0, SAMPLE) : rest
  return (
    <section aria-labelledby={heading ? id : undefined} aria-label={heading ? undefined : period.name} className={cn('flex flex-col gap-1', heading ? 'px-5 pb-5 pt-4.5' : 'px-3 pb-3.5')}>
      {heading && (
        <h2 id={id} className="m-0 mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-semibold leading-6.5 tracking-normal [font-variation-settings:'wdth'_88]">
          {period.name}
          {period.state === 'now' && <span className="rounded-full px-2 py-0.5 text-xs font-bold leading-4 text-tint-ink shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]">{words.now}</span>}
          <span className="basis-full text-sm font-normal leading-5 tabular-nums text-text-secondary">
            {words.span(formatTime(period.start), formatTime(period.end))} · {words.classes(open.count)}
          </span>
        </h2>
      )}
      {exceptions.map((line) => (
        <Exception key={line.id} line={line} on={line.id === selected} onSelect={onSelect} />
      ))}
      {rest.length > 0 && (
        <>
          <p className="mx-0.5 mb-0.5 mt-2.5 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{open.sentence}</p>
          <div className="gap-x-7 px-0.5 pb-1 pt-0.5 [columns:4_220px] phone:[columns:1]">
            {shown.map((line) => (
              <button
                key={line.id}
                type="button"
                data-item={line.id}
                onClick={() => onSelect?.(line.id)}
                className={cn('-mx-1.5 flex w-[calc(100%+12px)] min-w-0 cursor-pointer break-inside-avoid items-baseline gap-2.5 rounded-lg border-0 bg-transparent px-1.5 py-1.25 text-left text-sm leading-5 hover:bg-background-tertiary', focusRing, 'focus-visible:ring-inset')}
              >
                <b className="w-[4.2em] flex-none font-semibold tabular-nums">{line.className}</b>
                <span className="min-w-0 truncate text-text-secondary">
                  {line.subject} · {line.who}
                </span>
              </button>
            ))}
          </div>
          {shown.length < rest.length && <p className="m-0 px-4.5 py-3 text-phone-footnote leading-4.5 text-text-tertiary phone:px-0.5 phone:py-2.5">{words.showing(shown.length, rest.length)}</p>}
        </>
      )}
    </section>
  )
}

function Exception({ line, on, onSelect }: { line: WallLine; on: boolean } & Pick<ClassWallViewProps, 'onSelect'>) {
  const type = line.mark!
  return (
    <button
      type="button"
      data-item={line.id}
      aria-current={on || undefined}
      onClick={() => onSelect?.(line.id)}
      className={cn(
        'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border-0 px-3.5 py-1.5 text-left phone:flex-wrap phone:gap-y-0',
        on ? 'bg-background-tertiary shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]' : 'bg-background-primary',
        focusRing,
      )}
    >
      <LessonSwatch type={type} className={cn('h-3.5 w-3.5 rounded-md', type === 'away' && 'justify-center')} />
      <b className="w-24 flex-none text-phone-subhead font-semibold leading-5 phone:w-auto">{line.className}</b>
      <span className="min-w-0 flex-1 text-sm leading-5 text-text-secondary phone:basis-[calc(100%-80px)]">
        {line.subject} · {line.who}
      </span>
      <span className={cn('text-right text-phone-footnote font-semibold leading-4.5 phone:order-3 phone:basis-full phone:text-left', WHAT[type] ?? 'text-text-secondary')}>{line.what}</span>
    </button>
  )
}
