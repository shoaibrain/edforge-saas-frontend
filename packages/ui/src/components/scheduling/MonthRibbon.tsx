/**
 * MonthRibbon (SET-A7): the twelve BS months of a year, coloured by term,
 * with whole-month boundary handles and a card per term (DeskFirstRun, Terms).
 */
import { useId, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { bsMonthName, localDigits } from '@edforge/date-utils'
import { cn, focusRing } from '../../utils'
import { moveTermBoundary, termOfMonth, termRange, type TermSpan } from './termMath'

export interface MonthRibbonProps {
  bsYear: number
  terms: TermSpan[]
  onChange?: (terms: TermSpan[]) => void
  /** School days between two AD days, both included. Leave it out, or return null, to hide the count. */
  countSchoolDays?: (fromAD: string, toAD: string) => number | null | undefined
  /** A short line under a term's count, e.g. the breaks that fall in it. */
  termNote?: (term: TermSpan, index: number) => ReactNode
  disabled?: boolean
  className?: string
}

const SEQ = ['--chart-seq-2', '--chart-seq-3', '--chart-seq-4', '--chart-seq-5'] as const
const PALETTE: Record<number, number[]> = { 1: [2], 2: [0, 3], 3: [0, 2, 3], 4: [0, 1, 2, 3] }

const FILL: Record<(typeof SEQ)[number], string> = {
  '--chart-seq-2': 'bg-[rgb(var(--chart-seq-2))] text-[rgb(var(--area-academics-ink))]',
  '--chart-seq-3': 'bg-[rgb(var(--chart-seq-3))] text-[rgb(var(--area-academics-ink))]',
  '--chart-seq-4': 'bg-[rgb(var(--chart-seq-4))] text-[rgb(var(--text-inverted))]',
  '--chart-seq-5': 'bg-[rgb(var(--chart-seq-5))] text-[rgb(var(--text-inverted))]',
}
const EMPTY = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'

function termTone(index: number, count: number): string {
  const slot = (PALETTE[Math.min(Math.max(count, 1), 4)] ?? PALETTE[3]!)[index]
  return slot === undefined ? EMPTY : FILL[SEQ[slot]!]
}

/** The small bars on a term-count option card. No terms draws one grey bar. */
export function TermBars({ terms, className }: { terms: readonly TermSpan[]; className?: string }) {
  return (
    <span aria-hidden className={cn('flex gap-0.5', className)}>
      {terms.length === 0 ? (
        <span className={cn('h-2 flex-1 rounded-[3px]', EMPTY)} />
      ) : (
        terms.map((t, i) => (
          <span
            key={t.id}
            className={cn('h-2 rounded-[3px]', termTone(i, terms.length))}
            style={{ flexGrow: t.endMonth - t.startMonth + 1, flexBasis: 0 }}
          />
        ))
      )}
    </span>
  )
}

export function MonthRibbon({ bsYear, terms, onChange, countSchoolDays, termNote, disabled, className }: MonthRibbonProps) {
  const { t, i18n } = useTranslation('scheduling')
  const lang = i18n.language
  const tt = (key: string, defaultValue: string, values: Record<string, unknown> = {}) =>
    t(`term.${key}`, { defaultValue, ...values }) as string
  const n = (value: number) => localDigits(value, lang)
  const month = (m: number) => bsMonthName(m, lang)
  const dayMonth = (d: { month: number; day: number }) => tt('dayMonth', '{{day}} {{month}}', { day: n(d.day), month: month(d.month) })
  const hintId = useId()
  const trackRef = useRef<HTMLDivElement>(null)
  const latest = useRef(terms)
  latest.current = terms
  const editable = !disabled && !!onChange
  const owner = termOfMonth(terms)
  const termName = (i: number) => terms[i]?.name || tt('fallbackName', 'Term {{n}}', { n: n(i + 1) })

  const move = (index: number, delta: number) => {
    const next = moveTermBoundary(latest.current, index, delta)
    if (next[index]!.endMonth !== latest.current[index]!.endMonth) onChange?.(next)
  }

  const onHandleKey = (index: number) => (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0
    if (!delta) return
    e.preventDefault()
    move(index, delta)
  }

  const startDrag = (index: number) => (e: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current
    if (!track) return
    e.preventDefault()
    const onMove = (ev: PointerEvent) => {
      const rect = track.getBoundingClientRect()
      if (!rect.width) return
      const end = Math.round(((ev.clientX - rect.left) / rect.width) * 12)
      move(index, end - latest.current[index]!.endMonth)
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const rename = (index: number, name: string) =>
    onChange?.(terms.map((term, i) => (i === index ? { ...term, name } : term)))

  return (
    <div className={cn('flex flex-col gap-3.5', className)}>
      <div className="-mb-1.5 flex flex-wrap items-center justify-between gap-2">
        {editable && (
          <span className="text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
            {tt('dragHint', 'Drag a handle to move where a term ends')}
          </span>
        )}
        <span className="ms-auto text-xs text-[rgb(var(--text-tertiary))]">
          {tt('yearSpan', '{{from}} → {{to}} {{year}}', { from: month(1), to: month(12), year: n(bsYear) })}
        </span>
      </div>

      <div
        ref={trackRef}
        role="group"
        aria-label={tt('monthsLabel', 'Terms by month, {{year}}', { year: n(bsYear) })}
        className="relative grid grid-cols-12"
      >
        {owner.map((ti, i) => {
          const m = i + 1
          const first = ti !== owner[i - 1]
          const last = ti !== owner[i + 1]
          return (
            <span
              key={m}
              className={cn(
                'flex h-8.5 min-w-0 items-center justify-center text-2xs font-bold',
                termTone(ti, terms.length),
                first && i > 0 && 'ms-0.75 rounded-s-lg',
                first && i === 0 && 'rounded-s-lg',
                last && i < 11 && 'me-0.75 rounded-e-lg',
                last && i === 11 && 'rounded-e-lg',
              )}
            >
              {/* min-w-0: a flex item will not shrink below its text, so a long name spilled into the next month. */}
              <span aria-hidden className="min-w-0 truncate px-px">{bsMonthName(m, lang, 'short')}</span>
              <span className="sr-only">
                {ti >= 0
                  ? tt('monthTerm', '{{month}}, {{term}}', { month: month(m), term: termName(ti) })
                  : tt('monthNone', '{{month}}, no term', { month: month(m) })}
              </span>
            </span>
          )
        })}
        {editable &&
          terms.slice(0, -1).map((term, b) => {
            const next = terms[b + 1]!
            if (next.startMonth !== term.endMonth + 1) return null
            return (
              <div
                key={term.id}
                role="slider"
                tabIndex={0}
                aria-label={tt('boundary', 'Boundary between {{a}} and {{b}}', { a: termName(b), b: termName(b + 1) })}
                aria-valuemin={term.startMonth}
                aria-valuemax={next.endMonth - 1}
                aria-valuenow={term.endMonth}
                aria-valuetext={tt('after', 'after {{month}}', { month: month(term.endMonth) })}
                aria-describedby={hintId}
                onKeyDown={onHandleKey(b)}
                onPointerDown={startDrag(b)}
                className={cn(
                  'absolute top-1/2 z-10 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-lg',
                  focusRing,
                )}
                style={{ left: `${((term.endMonth / 12) * 100).toFixed(3)}%` }}
              >
                <span className="h-11 w-2.5 rounded-[5px] bg-[rgb(var(--background-secondary))] shadow-[0_1px_4px_rgb(var(--text-primary)/0.4)]" />
              </div>
            )
          })}
      </div>
      {editable && (
        <span id={hintId} className="sr-only">
          {tt('keyHint', 'Arrow left and right move this boundary by one month.')}
        </span>
      )}

      <ul aria-label={tt('cardsLabel', 'Terms')} className="flex flex-wrap gap-2.5">
        {terms.map((term, i) => {
          const range = termRange(bsYear, term)
          const days = countSchoolDays?.(range.fromAD, range.toAD)
          const note = termNote?.(term, i)
          return (
            <li
              key={term.id}
              className="min-w-40 flex-1 rounded-xl bg-[rgb(var(--background-secondary))] p-3 shadow-[0_0_0_1px_rgb(var(--separator))]"
            >
              <span className="flex items-center gap-2">
                <span aria-hidden className={cn('h-3 w-3 flex-none rounded', termTone(i, terms.length))} />
                {editable ? (
                  <input
                    // allow-native-form-control: the board edits the name in place as the card's title; Input adds a bordered shell
                    value={term.name}
                    aria-label={tt('nameLabel', 'Name of term {{n}}', { n: n(i + 1) })}
                    onChange={(e) => rename(i, e.target.value)}
                    className={cn(
                      'min-h-11 min-w-0 flex-1 rounded-md bg-transparent text-phone-subhead font-bold text-[rgb(var(--text-primary))] -my-3',
                      focusRing,
                    )}
                  />
                ) : (
                  <span className="min-w-0 flex-1 truncate text-phone-subhead font-bold text-[rgb(var(--text-primary))]">
                    {termName(i)}
                  </span>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-[rgb(var(--text-secondary))]">
                {tt('range', '{{from}} – {{to}}', { from: dayMonth(range.from), to: dayMonth(range.to) })}
              </span>
              {typeof days === 'number' && (
                <span className="mt-2 block text-phone-title3 font-extrabold tabular-nums text-[rgb(var(--text-primary))]">
                  {n(days)}
                  <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">
                    {' '}
                    {tt('daysUnit', 'school days', { count: days })}
                  </span>
                </span>
              )}
              {note && <span className="mt-1 block text-xs text-[rgb(var(--text-tertiary))]">{note}</span>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
