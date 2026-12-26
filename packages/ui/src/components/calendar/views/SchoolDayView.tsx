import { useId, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn, focusRing } from '../../../utils'
import { glyphOf, keepTogether, type BellRow, type CalendarItem, type DayNeed, type KindRegistry, type LayerId, type LessonMarkType, type SchoolDay, type StatusTone } from '../engine'
import { RowTarget } from './ItemRow'
import { KindMark } from './KindMark'
import { HATCH, LAYER_VALUES, NEUTRAL_BADGE } from './layer-style'

export interface SchoolDayViewWords {
  allDay: string
  beforeSchool: string
  afterSchool: string
  needsSomeone: string
  things: (count: number) => string
  /** Said only beside something that isn't. */
  asPlanned: string
  seeAll: (classes: number) => string
}

export const SCHOOL_DAY_VIEW_WORDS: SchoolDayViewWords = {
  allDay: 'All day',
  beforeSchool: 'Before school',
  afterSchool: 'After school',
  needsSomeone: 'Needs someone',
  things: (count) => (count === 1 ? '1 thing' : `${count} things`),
  asPlanned: 'Every other lesson is as planned',
  seeAll: (classes) => (classes === 1 ? 'See the class, period by period' : `See all ${classes.toLocaleString('en-US')} classes, period by period`),
}

export interface SchoolDayViewProps {
  /** "Today on the bell", for a screen reader. */
  label: string
  /** Built by `schoolDay`. */
  day: SchoolDay
  /** How many classes the school has. */
  classes: number
  kinds: KindRegistry
  /** Minutes from midnight, shown on the period that is on. */
  now?: number
  selected?: string
  onSelect?: (id: string) => void
  /** The button that sees to a need: "Find a cover", "Remind the teachers". */
  actionFor?: (need: DayNeed) => ReactNode
  /** Opens every class, period by period. */
  onShowAll?: () => void
  /** The address of that page. */
  allHref?: string
  /** The open quick look (`QuickLookInline`); a phone uses the sheet instead. */
  look?: ReactNode
  formatTime: (minute: number) => string
  words?: SchoolDayViewWords
  className?: string
}

const CARD = 'rounded-[18px] bg-background-secondary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))]'
const OUTLINE = 'shadow-[inset_0_0_0_1px_rgb(var(--separator))]'
const TONE: Record<StatusTone, string> = { warning: 'text-state-warning-fg', danger: 'text-state-danger-fg' }

/** The school's day for whoever runs it: the bell, and what needs someone. Two cards of its own, so it takes no `CalendarPane`. */
export function SchoolDayView({ label, day, classes, kinds, now, selected, onSelect, actionFor, onShowAll, allHref, look, formatTime, words = SCHOOL_DAY_VIEW_WORDS, className }: SchoolDayViewProps) {
  const chip = { kinds, onSelect, formatTime }
  const heading = useId()
  const needed = day.needs.length > 0
  const beside = needed || day.notes.length > 0 || Boolean(look) || Boolean(onShowAll)
  return (
    <div className={cn('grid items-start gap-4 text-sm leading-5.5 text-text-primary', beside && 'grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)] touch:grid-cols-1', className)}>
      <section aria-label={label} className={cn(CARD, 'min-w-0 py-1.5')}>
        {day.allDay.length > 0 && (
          <div className={BELL_ROW}>
            <span className={TIME}>
              <b className={BAND}>{words.allDay}</b>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              {day.allDay.map((item) => (
                <Chip key={item.id} item={item} on={item.id === selected} {...chip} />
              ))}
            </span>
          </div>
        )}
        {day.rows.map((row) => (
          <Period key={row.id} row={row} now={now} selected={selected} words={words} {...chip} />
        ))}
      </section>
      {beside && (
        <section aria-labelledby={needed ? heading : undefined} className={cn(CARD, 'flex min-w-0 flex-col gap-2.5 p-4', needed && 'touch:-order-1')}>
          {needed && (
            <h2 id={heading} className="m-0 mb-0.5 flex items-baseline gap-2 font-display text-phone-body font-semibold leading-5.5 tracking-normal [font-variation-settings:'wdth'_88]">
              {words.needsSomeone}
              <span className="font-sans text-phone-footnote font-medium leading-4.5 text-text-secondary">{words.things(day.needs.length)}</span>
            </h2>
          )}
          {day.needs.map((need) => (
            <Need key={need.id} need={need} on={need.id === selected} kinds={kinds} action={actionFor?.(need)} formatTime={formatTime} />
          ))}
          {look}
          {day.notes.length > 0 && (
            <ul className="m-0 mt-0.5 flex list-none flex-col gap-1.5 p-0 text-phone-footnote leading-4.5 text-text-secondary">
              {day.notes.map((note) => (
                <li key={note.id} className="flex items-center gap-2">
                  <LessonSwatch type={note.mark} />
                  {note.words}
                </li>
              ))}
            </ul>
          )}
          {onShowAll && (
            <RowTarget id="all" href={allHref} onSelect={onShowAll} className={cn('mt-1 flex cursor-pointer items-center justify-between gap-3 rounded-xl border-0 bg-transparent p-3 text-left', OUTLINE, focusRing)}>
              <span className="flex flex-col">
                {day.needs.length + day.notes.length > 0 && <b className="text-sm font-semibold leading-4.5">{words.asPlanned}</b>}
                <span className="text-xs leading-4 text-tint-ink">{words.seeAll(classes)}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" strokeWidth={1.75} />
            </RowTarget>
          )}
        </section>
      )}
    </div>
  )
}

const BELL_ROW = 'grid grid-cols-[92px_minmax(0,1fr)] gap-3 px-4 py-2.25 [&+&]:shadow-[inset_0_0.5px_0_rgb(var(--separator))]'
const TIME = 'flex flex-col tabular-nums [&>b]:whitespace-nowrap [&>b]:normal-nums'
const BAND = 'text-phone-footnote font-semibold leading-4.5 text-text-secondary'

type ChipContext = Pick<SchoolDayViewProps, 'kinds' | 'onSelect' | 'formatTime'>

function Period({ row, now, selected, words, ...chip }: { row: BellRow; now?: number; selected?: string; words: SchoolDayViewWords } & ChipContext) {
  const band = row.kind !== 'period'
  const past = row.state === 'past'
  return (
    <div aria-current={row.state === 'now' ? 'time' : undefined} className={cn(BELL_ROW, band && 'py-1.75', row.state === 'now' && 'bg-[color-mix(in_srgb,rgb(var(--tint-soft))_45%,transparent)]')}>
      <span className={TIME}>
        {row.name === undefined ? (
          <b className={BAND}>{row.kind === 'before' ? words.beforeSchool : words.afterSchool}</b>
        ) : (
          <>
            <b className={band ? BAND : cn('text-sm font-[650] leading-4.5', past && 'text-text-secondary')}>{chip.formatTime(row.start)}</b>
            <span className="text-xs leading-4 text-text-secondary">{row.name}</span>
          </>
        )}
        {row.state === 'now' && now !== undefined && <span className="text-xs font-[650] leading-4 text-state-danger-fg">{chip.formatTime(now)}</span>}
      </span>
      <span className="flex min-w-0 flex-col justify-center gap-1.5">
        {row.lessons && (
          <span className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-1 text-phone-footnote leading-4.5', past && 'text-text-secondary')}>
            {row.lessons}
            {row.marks.map((mark) => (
              <span key={mark.words} className="inline-flex items-center gap-1.5 font-semibold">
                <LessonSwatch type={mark.type} />
                {mark.words}
              </span>
            ))}
          </span>
        )}
        {row.quiet && <span className="text-phone-footnote leading-4.5 text-text-tertiary">{row.quiet}</span>}
        {row.items.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {row.items.map((item) => (
              <Chip key={item.id} item={item} on={item.id === selected} {...chip} />
            ))}
          </span>
        )}
      </span>
    </div>
  )
}

/** Layers whose mark sits in a neutral badge: they have no hue, or they are absence. */
const NEUTRAL_LAYERS: ReadonlySet<LayerId> = new Set(['events', 'holidays', 'leave'])

function Chip({ item, on, kinds, onSelect, formatTime }: { item: CalendarItem; on: boolean } & ChipContext) {
  const layer = kinds.layerOf(item.kind) ?? 'events'
  const { glyph: Glyph } = glyphOf(kinds, item.kind)
  const allDay = item.startMinute === undefined
  const title = keepTogether(allDay ? (item.short ?? item.title) : item.title)
  const when = allDay ? undefined : [formatTime(item.startMinute!), item.where && keepTogether(item.where)].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      data-item={item.id}
      aria-label={[allDay ? (item.short ?? item.title) : item.title, item.startMinute !== undefined && formatTime(item.startMinute), item.where, item.status?.word].filter(Boolean).join(', ')}
      aria-expanded={onSelect ? on : undefined}
      onClick={() => onSelect?.(item.id)}
      className={cn(
        'inline-flex min-h-7.5 max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg border-0 py-1 pl-2 pr-2.5 text-left text-phone-footnote font-medium leading-4.25',
        LAYER_VALUES[layer],
        layer === 'leave'
          ? HATCH
          : cn(
              'bg-[var(--lyf)]',
              layer === 'events' && 'shadow-[0_0_0_0.5px_color-mix(in_srgb,rgb(var(--text-primary))_14%,transparent),0_1px_2px_color-mix(in_srgb,rgb(var(--text-primary))_10%,transparent)] dark:shadow-none',
            ),
        on && 'shadow-[0_0_0_2px_rgb(var(--tint))] dark:shadow-[0_0_0_2px_rgb(var(--tint))]',
        focusRing,
      )}
    >
      <span aria-hidden="true" className={cn('grid h-4.5 w-4.5 flex-none place-items-center rounded-[5px]', NEUTRAL_LAYERS.has(layer) ? NEUTRAL_BADGE : 'bg-[var(--lyb)] text-background-secondary')}>
        <Glyph className="h-3 w-3" strokeWidth={2.25} />
      </span>
      <b className={cn('text-[var(--lyi)]', item.mine ? 'font-bold' : allDay ? 'font-semibold' : 'font-medium')}>{title}</b>
      {when && <span className="text-xs font-medium leading-4.25 text-text-secondary">{when}</span>}
      {item.status && <em className={cn('text-xs font-[650] not-italic leading-4.25', item.status.tone ? TONE[item.status.tone] : 'text-text-secondary')}>{item.status.word}</em>}
      {item.mine && <span aria-hidden="true" className="ml-0.5 h-1.75 w-1.75 flex-none rounded-full bg-[var(--lyb)]" />}
    </button>
  )
}

interface NeedProps extends Pick<SchoolDayViewProps, 'kinds' | 'formatTime'> {
  need: DayNeed
  on: boolean
  action?: ReactNode
}

function Need({ need, on, kinds, action, formatTime }: NeedProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-[64px_14px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-xl px-3 py-2.5 phone:grid-cols-[56px_14px_minmax(0,1fr)] [&>:nth-child(4)]:phone:col-start-3 [&>:nth-child(4)]:phone:justify-self-start',
        need.mark === 'noTeacher'
          ? 'bg-[color-mix(in_srgb,rgb(var(--state-danger-mark))_10%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,rgb(var(--state-danger-mark))_40%,transparent)]'
          : on
            ? 'bg-tint-soft shadow-[inset_0_0_0_1.5px_rgb(var(--tint-ink))]'
            : OUTLINE,
      )}
    >
      <span className={TIME}>
        <b className="text-phone-footnote font-[650] leading-4.25">{formatTime(need.start)}</b>
        <span className="text-xs leading-3.75 text-text-secondary">{need.under}</span>
      </span>
      {need.mark ? <LessonSwatch type={need.mark} /> : <KindMark kind={need.item!.kind} kinds={kinds} />}
      <span className="flex min-w-0 flex-col">
        <b className="text-sm font-semibold leading-4.5">{keepTogether(need.title)}</b>
        {need.detail && <span className={cn('text-xs leading-4', need.tone ? TONE[need.tone] : 'text-text-secondary')}>{need.detail}</span>}
      </span>
      {action}
    </div>
  )
}

const SWATCH: Record<LessonMarkType, string> = {
  noTeacher: 'bg-state-danger-mark',
  notMarked: 'bg-state-warning-mark',
  covered: 'shadow-[inset_0_0_0_2px_rgb(var(--text-primary))]',
  away: "shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] before:h-1.5 before:w-1.5 before:rounded-full before:bg-text-primary before:content-['']",
}

/** A lesson's mark: filled when someone has to act, open when it is looked after. The words beside it say the same. */
export function LessonSwatch({ type, className }: { type: LessonMarkType; className?: string }) {
  return <span aria-hidden="true" className={cn('box-border flex h-3 w-3 flex-none items-center justify-center rounded-[3px]', SWATCH[type], className)} />
}
