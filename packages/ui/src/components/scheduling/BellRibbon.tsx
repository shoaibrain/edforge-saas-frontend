/**
 * BellRibbon (SET-A6): one bell's blocks on a time axis, sized by minutes.
 * Horizontal is the shift form's editor (DeskShiftForm); vertical is the
 * school-day timeline column (DeskDay). Edit mode adds boundary drags, a
 * length stepper, presets and a live fit check.
 */
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Check, Coffee, Minus, Plus } from 'lucide-react'
import { localDigits } from '@edforge/date-utils'
import { cn, focusRing } from '../../utils'
import { checkFit, fraction, isBreak, lengthOf, moveBoundary, resizeBlock, snap, toMinutes, type BellBlock, type FitIssue } from './bellMath'

export interface BellPreset {
  id: string
  label: string
  blocks: BellBlock[]
}

export type BellTone = 'academics' | 'morning' | 'day'

export interface BellRibbonProps {
  blocks: BellBlock[]
  orientation?: 'horizontal' | 'vertical'
  mode?: 'read' | 'edit'
  /** HH:MM */
  now?: string
  overlap?: { start: string; end: string; label: string }
  dayStart?: string
  dayEnd?: string
  selectedId?: string
  onSelect?: (id: string) => void
  onChange?: (blocks: BellBlock[]) => void
  presets?: BellPreset[]
  stepMinutes?: number
  tone?: BellTone
  /** Vertical only: the hour ruler beside the column. */
  showRuler?: boolean
  onAdd?: (kind: 'period' | 'break') => void
  onRemove?: (id: string) => void
  /** Puts a new block right after `afterId`; the later blocks move to make room (a tiffin or an assembly mid-day). */
  onInsertAfter?: (afterId: string, kind: 'period' | 'break') => void
  /** The list's accessible name, e.g. the shift's name. */
  label?: string
  className?: string
}

const TONES: Record<BellTone, { solid: string; soft: string; ink: string; band: string; tile: string }> = {
  academics: {
    solid: 'bg-[rgb(var(--area-academics))] text-[rgb(var(--text-on-accent))]',
    soft: 'bg-[rgb(var(--area-academics-soft))] shadow-[inset_3px_0_0_rgb(var(--area-academics))] text-[rgb(var(--area-academics-ink))]',
    ink: 'text-[rgb(var(--area-academics))]',
    band: 'bg-gradient-to-b from-[rgb(var(--area-academics)/0.6)] to-[rgb(var(--area-academics)/0.8)] text-[rgb(var(--text-on-accent))]',
    tile: 'bg-[rgb(var(--area-academics-soft)/0.45)] border-[rgb(var(--area-academics)/0.2)]',
  },
  morning: {
    solid: 'bg-[rgb(var(--state-warning-border))] text-[rgb(var(--text-on-accent))]',
    soft: 'bg-[rgb(var(--state-warning-bg)/0.6)] shadow-[inset_3px_0_0_rgb(var(--state-warning-border))] text-[rgb(var(--state-warning-fg))]',
    ink: 'text-[rgb(var(--state-warning-fg))]',
    band: 'bg-gradient-to-b from-[rgb(var(--state-warning-border)/0.6)] to-[rgb(var(--state-warning-border)/0.85)] text-[rgb(var(--text-on-accent))]',
    tile: 'bg-[rgb(var(--state-warning-bg)/0.45)] border-[rgb(var(--state-warning-border)/0.25)]',
  },
  day: {
    solid: 'bg-[rgb(var(--crayon-blue))] text-[rgb(var(--text-on-accent))]',
    soft: 'bg-[rgb(var(--crayon-blue-soft)/0.6)] shadow-[inset_3px_0_0_rgb(var(--crayon-blue))] text-[rgb(var(--crayon-blue-ink))]',
    ink: 'text-[rgb(var(--crayon-blue-ink))]',
    band: 'bg-gradient-to-b from-[rgb(var(--crayon-blue)/0.6)] to-[rgb(var(--crayon-blue)/0.85)] text-[rgb(var(--text-on-accent))]',
    tile: 'bg-[rgb(var(--crayon-blue-soft)/0.45)] border-[rgb(var(--crayon-blue)/0.25)]',
  },
}

const HATCH_WARM =
  'bg-[repeating-linear-gradient(135deg,rgb(var(--state-warning-bg))_0_6px,rgb(var(--state-warning-bg)/0.45)_6px_12px)] text-[rgb(var(--state-warning-fg))]'
const HATCH_NEUTRAL =
  'bg-[repeating-linear-gradient(135deg,rgb(var(--background-tertiary))_0_5px,rgb(var(--background-primary))_5px_10px)] text-[rgb(var(--text-secondary))]'

function useBellText() {
  const { t, i18n } = useTranslation('scheduling')
  const lang = i18n.language
  const n = (value: number) => localDigits(value, lang)
  const tt = (key: string, defaultValue: string, values: Record<string, unknown> = {}) =>
    t(`bell.${key}`, { defaultValue, ...values }) as string
  const time = (hhmm: string | number) => {
    const total = typeof hhmm === 'number' ? hhmm : toMinutes(hhmm)
    return `${n(Math.floor(total / 60))}:${localDigits(String(total % 60).padStart(2, '0'), lang)}`
  }
  const min = (count: number) => tt('min', '{{n}} min', { n: n(count) })
  const minutes = (count: number) => tt('minutes', '{{n}} minutes', { count, n: n(count) })
  const short = (block: BellBlock) => {
    const num = /(\d+)\s*$/.exec(block.name)?.[1]
    return num ? tt('short', 'P{{n}}', { n: n(Number(num)) }) : block.name
  }
  const issue = (i: FitIssue, dayStart?: string, dayEnd?: string, end?: string) => {
    switch (i.kind) {
      case 'overlap':
        return tt('fit.overlap', '{{a}} and {{b}} overlap by {{n}} min', { a: i.a, b: i.b, n: n(i.minutes) })
      case 'gap':
        return tt('fit.gap', '{{n}} min gap between {{a}} and {{b}}', { a: i.a, b: i.b, n: n(i.minutes) })
      case 'startsEarly':
        return tt('fit.startsEarly', 'Starts {{n}} min before {{dayStart}}', { n: n(i.minutes), dayStart: time(dayStart ?? 0) })
      case 'startsLate':
        return tt('fit.startsLate', 'Starts {{n}} min after {{dayStart}}', { n: n(i.minutes), dayStart: time(dayStart ?? 0) })
      case 'endsLate':
        return tt('fit.endsLate', 'Ends at {{end}}, {{n}} min after {{dayEnd}}', { n: n(i.minutes), end: time(end ?? 0), dayEnd: time(dayEnd ?? 0) })
      case 'endsEarly':
        return tt('fit.endsEarly', 'Ends at {{end}}, {{n}} min before {{dayEnd}}', { n: n(i.minutes), end: time(end ?? 0), dayEnd: time(dayEnd ?? 0) })
    }
  }
  return { tt, n, time, min, minutes, short, issue }
}

function sameShape(a: readonly BellBlock[], b: readonly BellBlock[]) {
  return (
    a.length === b.length &&
    a.every((x, i) => x.startTime === b[i]!.startTime && x.endTime === b[i]!.endTime && isBreak(x) === isBreak(b[i]!))
  )
}

export function BellRibbon({
  blocks,
  orientation = 'horizontal',
  mode = 'read',
  now,
  overlap,
  dayStart,
  dayEnd,
  selectedId,
  onSelect,
  onChange,
  presets,
  stepMinutes = 5,
  tone = 'academics',
  showRuler = true,
  onAdd,
  onRemove,
  onInsertAfter,
  label,
  className,
}: BellRibbonProps) {
  const text = useBellText()
  const hintId = useId()
  const vertical = orientation === 'vertical'
  const editing = mode === 'edit'
  const [ownSelected, setOwnSelected] = useState<string>()
  const selected = selectedId ?? ownSelected
  const latest = useRef(blocks)
  latest.current = blocks
  const trackRef = useRef<HTMLDivElement>(null)
  const colours = TONES[tone]

  const starts = blocks.map((b) => toMinutes(b.startTime))
  const ends = blocks.map((b) => toMinutes(b.endTime))
  const from = Math.min(...starts, ...(dayStart ? [toMinutes(dayStart)] : []), ...(starts.length ? [] : [0]))
  const to = Math.max(...ends, ...(dayEnd ? [toMinutes(dayEnd)] : []), from + 60)
  const pos = (t: string | number) => `${(fraction(t, from, to) * 100).toFixed(3)}%`
  const span = (a: string | number, b: string | number) =>
    `${((fraction(b, from, to) - fraction(a, from, to)) * 100).toFixed(3)}%`
  const place = (a: string | number, b: string | number) =>
    vertical ? { top: pos(a), height: span(a, b) } : { left: pos(a), width: span(a, b) }

  const select = (id: string) => {
    setOwnSelected(id)
    onSelect?.(id)
  }
  const change = (next: BellBlock[]) => onChange?.(next)

  const onBlockKey = (index: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!editing) return
    const forward = vertical ? 'ArrowDown' : 'ArrowRight'
    const back = vertical ? 'ArrowUp' : 'ArrowLeft'
    if (e.key !== forward && e.key !== back) return
    e.preventDefault()
    select(blocks[index]!.id)
    change(moveBoundary(blocks, index, e.key === forward ? stepMinutes : -stepMinutes, stepMinutes))
  }

  const startDrag = (index: number) => (e: ReactPointerEvent<HTMLSpanElement>) => {
    const track = trackRef.current
    if (!track) return
    e.preventDefault()
    select(blocks[index]!.id)
    const axisFrom = from
    const axisTo = to
    const move = (ev: PointerEvent) => {
      const rect = track.getBoundingClientRect()
      const size = vertical ? rect.height : rect.width
      if (!size) return
      const offset = vertical ? ev.clientY - rect.top : ev.clientX - rect.left
      const minutes = snap(axisFrom + (offset / size) * (axisTo - axisFrom), stepMinutes)
      const current = latest.current
      const delta = minutes - toMinutes(current[index]!.endTime)
      if (delta) change(moveBoundary(current, index, delta, stepMinutes))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const nowMinutes = now ? toMinutes(now) : undefined
  const isCurrent = (b: BellBlock) =>
    nowMinutes !== undefined && !isBreak(b) && nowMinutes >= toMinutes(b.startTime) && nowMinutes < toMinutes(b.endTime)
  const blockLabel = (b: BellBlock) =>
    text.tt('blockLabel', '{{name}}, {{from}} to {{to}}, {{length}}', {
      name: b.name,
      from: text.time(b.startTime),
      to: text.time(b.endTime),
      length: text.minutes(lengthOf(b)),
    })
  const interactive = editing || !!onSelect

  const renderBlock = (b: BellBlock, index: number) => {
    const brk = isBreak(b)
    const chosen = b.id === selected
    const length = lengthOf(b)
    const body = vertical ? (
      brk ? (
        <span className={cn('flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs', HATCH_NEUTRAL)}>
          <Coffee aria-hidden className="h-3.5 w-3.5 flex-none" />
          <span className="truncate">{text.tt('breakLength', '{{name}} · {{n}} min', { name: b.name, n: text.n(length) })}</span>
        </span>
      ) : (
        <span
          className={cn(
            'flex h-full items-center justify-between gap-2 rounded-lg pe-2.5 ps-3 text-phone-footnote',
            isCurrent(b) ? colours.solid : colours.soft,
            chosen && 'ring-2 ring-[rgb(var(--border-focus))]',
          )}
        >
          <b className="truncate font-semibold">{b.name}</b>
          <span className="whitespace-nowrap text-xs tabular-nums opacity-85">
            {text.time(b.startTime)} – {text.time(b.endTime)}
          </span>
        </span>
      )
    ) : brk ? (
      <span
        className={cn(
          'flex h-full flex-col items-center justify-center rounded-[10px] text-2xs font-bold',
          HATCH_WARM,
          chosen && 'shadow-[0_0_0_3px_rgb(var(--background-secondary)),0_0_0_5px_rgb(var(--state-warning-border))]',
        )}
      >
        <Coffee aria-hidden className="h-4 w-4" />
        <span className="max-w-full truncate px-1">{b.name}</span>
      </span>
    ) : (
      <span
        className={cn(
          'flex h-full flex-col items-center justify-center overflow-hidden rounded-[10px]',
          chosen
            ? cn(colours.solid, 'shadow-[0_0_0_3px_rgb(var(--background-secondary)),0_0_0_5px_currentColor]', colours.ink)
            : colours.band,
        )}
      >
        <span className={cn('text-phone-subhead font-extrabold', chosen && 'text-[rgb(var(--text-on-accent))]')}>{text.short(b)}</span>
        <span className={cn('text-2xs font-semibold opacity-90', chosen && 'text-[rgb(var(--text-on-accent))]')}>
          {text.min(length)}
        </span>
      </span>
    )
    return (
      <div
        key={b.id}
        role="listitem"
        className={cn('absolute', vertical ? 'inset-x-0 py-px' : 'inset-y-0 px-0.5')}
        style={place(b.startTime, b.endTime)}
      >
        {interactive ? (
          <button
            type="button"
            aria-label={blockLabel(b)}
            aria-pressed={chosen}
            aria-describedby={editing ? hintId : undefined}
            onClick={() => select(b.id)}
            onKeyDown={onBlockKey(index)}
            className={cn('block h-full w-full rounded-[10px] text-start', focusRing)}
          >
            {body}
          </button>
        ) : (
          <div aria-label={blockLabel(b)} role="group" className="h-full">
            {body}
          </div>
        )}
      </div>
    )
  }

  const handles = editing
    ? blocks.slice(0, -1).map((b, i) => (
        <span
          key={`h-${b.id}`}
          aria-hidden
          data-testid="bell-handle"
          onPointerDown={startDrag(i)}
          className={cn(
            'absolute z-10 flex h-11 w-11 touch-none items-center justify-center',
            vertical ? 'left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize' : 'top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
          )}
          style={vertical ? { top: pos(b.endTime) } : { left: pos(b.endTime) }}
        >
          <span
            className={cn(
              'rounded bg-[rgb(var(--background-secondary))] shadow-[0_1px_3px_rgb(var(--text-primary)/0.35)]',
              vertical ? 'h-2 w-6.5' : 'h-6.5 w-2',
            )}
          />
        </span>
      ))
    : null

  const overlays = (
    <>
      {overlap && (
        <div
          role="img"
          aria-label={overlap.label}
          title={overlap.label}
          className={cn('absolute rounded-md bg-[rgb(var(--tint)/0.08)]', vertical ? 'inset-x-0' : '-inset-y-1')}
          style={place(overlap.start, overlap.end)}
        />
      )}
      {now && nowMinutes! >= from && nowMinutes! <= to && (
        <div
          role="img"
          aria-label={text.tt('now', 'Now {{time}}', { time: text.time(now) })}
          data-testid="bell-now"
          className={cn(
            'pointer-events-none absolute z-20 border-[rgb(var(--text-primary))]',
            vertical ? 'inset-x-0 border-t-2' : '-inset-y-1 border-s-2',
          )}
          style={vertical ? { top: pos(now) } : { left: pos(now) }}
        >
          <span
            className={cn(
              'absolute flex h-4.5 items-center rounded-full bg-[rgb(var(--background-inverse))] px-1.5 text-2xs font-bold tabular-nums text-[rgb(var(--text-inverted))]',
              vertical ? '-left-11 -top-2.5' : '-top-5 -translate-x-1/2',
            )}
          >
            {text.time(now)}
          </span>
        </div>
      )}
    </>
  )

  const listLabel = label ?? text.tt('listLabel', 'Bell times')
  const list = (
    <div role="list" aria-label={listLabel} className="absolute inset-0">
      {blocks.map(renderBlock)}
    </div>
  )

  if (vertical) {
    const hours: number[] = []
    for (let h = Math.ceil(from / 60) * 60; h <= to; h += 60) hours.push(h)
    return (
      <div className={cn('relative', className)} style={{ height: to - from }}>
        {showRuler &&
          hours.map((h) => (
            <div key={h} aria-hidden className="absolute inset-x-0" style={{ top: pos(h) }}>
              <span className="absolute left-0 -top-1.75 w-13 pe-2 text-end text-2xs tabular-nums text-[rgb(var(--text-tertiary))]">
                {text.time(h)}
              </span>
              <span className="absolute left-13 right-0 border-t border-[rgb(var(--separator))]" />
            </div>
          ))}
        <div ref={trackRef} className={cn('absolute inset-y-0 right-0', showRuler ? 'left-15' : 'left-0')}>
          {list}
          {handles}
          {overlays}
        </div>
        {editing && <span id={hintId} className="sr-only">{text.tt('keyHintVertical', 'Arrow up and down move the end of this block by {{n}} minutes.', { n: text.n(stepMinutes) })}</span>}
      </div>
    )
  }

  const fit = checkFit(blocks, dayStart, dayEnd)
  const chosenBlock = editing ? blocks.find((b) => b.id === selected) : undefined
  const presetChip = 'inline-flex h-7.5 items-center rounded-full px-3 text-phone-footnote font-semibold phone:h-11'

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {editing && presets && presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="me-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">{text.tt('startFrom', 'Start from')}</span>
          {presets.map((p) => {
            const active = sameShape(p.blocks, blocks)
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => change(p.blocks)}
                className={cn(
                  presetChip,
                  focusRing,
                  active
                    ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))] shadow-[inset_0_0_0_1.5px_rgb(var(--tint))]'
                    : 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]',
                )}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      )}
      <div aria-hidden className="relative -mb-1.5 mt-1 h-4 text-2xs font-semibold tabular-nums text-[rgb(var(--text-secondary))]">
        {blocks.map((b, i) => (
          <span key={b.id} className={cn('absolute', i > 0 && '-translate-x-1/2')} style={{ left: pos(b.startTime) }}>
            {text.time(b.startTime)}
          </span>
        ))}
        {blocks.length > 0 && <span className="absolute right-0">{text.time(fit.end)}</span>}
      </div>
      <div ref={trackRef} className="relative h-16">
        {list}
        {handles}
        {overlays}
      </div>
      {editing && (
        <>
          <span id={hintId} className="sr-only">
            {text.tt('keyHint', 'Arrow left and right move the end of this block by {{n}} minutes.', { n: text.n(stepMinutes) })}
          </span>
          <div className="flex flex-wrap items-center gap-2 text-phone-footnote">
            <div
              role="status"
              data-testid="bell-fit"
              className={cn(
                'flex flex-col gap-0.5',
                fit.exact ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--state-warning-fg))]',
              )}
            >
              {fit.exact ? (
                <span className="flex items-center gap-2">
                  <Check aria-hidden className="h-4 w-4 flex-none" strokeWidth={2.6} />
                  {text.tt(
                    fit.breaks ? 'fit.exact' : 'fit.exactNoBreaks',
                    fit.breaks ? '{{periods}} and {{breaks}} fill {{from}} to {{to}} exactly' : '{{periods}} fill {{from}} to {{to}} exactly',
                    {
                    periods: text.tt('periods', '{{n}} periods', { count: fit.periods, n: text.n(fit.periods) }),
                    breaks: text.tt('breaks', '{{n}} breaks', { count: fit.breaks, n: text.n(fit.breaks) }),
                    from: text.time(dayStart ?? fit.start),
                    to: text.time(dayEnd ?? fit.end),
                    },
                  )}
                </span>
              ) : (
                fit.issues.map((issue, i) => (
                  <span key={i} className="flex items-center gap-2">
                    <AlertTriangle aria-hidden className="h-4 w-4 flex-none" />
                    {text.issue(issue, dayStart, dayEnd, fit.end)}
                  </span>
                ))
              )}
            </div>
            {onAdd && (
              <span className="ms-auto flex gap-4">
                {(['period', 'break'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-label={kind === 'period' ? text.tt('addPeriod', 'Add a period') : text.tt('addBreak', 'Add a break')}
                    onClick={() => onAdd(kind)}
                    className={cn('inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[rgb(var(--tint))]', focusRing)}
                  >
                    <Plus aria-hidden className="h-4 w-4" />
                    {kind === 'period' ? text.tt('period', 'Period') : text.tt('break', 'Break')}
                  </button>
                ))}
              </span>
            )}
          </div>
          {chosenBlock && (
            <div className={cn('flex flex-wrap items-center gap-3.5 rounded-xl border px-3.5 py-3', colours.tile)}>
              <span
                aria-hidden
                className={cn(
                  'flex h-10 w-10 flex-none items-center justify-center rounded-[11px] font-extrabold',
                  isBreak(chosenBlock) ? HATCH_WARM : colours.solid,
                )}
              >
                {isBreak(chosenBlock) ? <Coffee className="h-5 w-5" /> : text.short(chosenBlock)}
              </span>
              <span className="min-w-44 flex-1 text-phone-footnote text-[rgb(var(--text-secondary))]">
                <b className="block text-phone-subhead text-[rgb(var(--text-primary))]">
                  {text.tt('editorTitle', '{{name}} · {{from}} – {{to}}', {
                    name: chosenBlock.name,
                    from: text.time(chosenBlock.startTime),
                    to: text.time(chosenBlock.endTime),
                  })}
                </b>
                {text.tt('editorHint', 'Drag its edges on the ribbon, or set the length')}
              </span>
              <span
                role="group"
                aria-label={text.tt('lengthOf', 'Length of {{name}}', { name: chosenBlock.name })}
                className="inline-flex h-8.5 items-center rounded-[9px] bg-[rgb(var(--background-secondary))] shadow-[0_0_0_1px_rgb(var(--area-academics)/0.2)] phone:h-11"
              >
                <button
                  type="button"
                  aria-label={text.tt('shorter', '{{n}} minutes shorter', { n: text.n(stepMinutes) })}
                  disabled={lengthOf(chosenBlock) <= stepMinutes}
                  onClick={() => change(resizeBlock(blocks, chosenBlock.id, -stepMinutes, stepMinutes))}
                  className={cn('flex h-full w-8.5 items-center justify-center rounded-[9px] disabled:opacity-40 phone:w-11', colours.ink, focusRing)}
                >
                  <Minus aria-hidden className="h-4 w-4" />
                </button>
                <span aria-live="polite" className="min-w-15.5 text-center font-bold tabular-nums text-[rgb(var(--text-primary))]">
                  {text.min(lengthOf(chosenBlock))}
                </span>
                <button
                  type="button"
                  aria-label={text.tt('longer', '{{n}} minutes longer', { n: text.n(stepMinutes) })}
                  onClick={() => change(resizeBlock(blocks, chosenBlock.id, stepMinutes, stepMinutes))}
                  className={cn('flex h-full w-8.5 items-center justify-center rounded-[9px] phone:w-11', colours.ink, focusRing)}
                >
                  <Plus aria-hidden className="h-4 w-4" />
                </button>
              </span>
              {onInsertAfter && (
                <span className="flex basis-full flex-wrap gap-x-4">
                  {(['break', 'period'] as const).map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onInsertAfter(chosenBlock.id, kind)}
                      className={cn('inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[rgb(var(--tint))]', focusRing)}
                    >
                      {kind === 'break' ? <Coffee aria-hidden className="h-4 w-4" /> : <Plus aria-hidden className="h-4 w-4" />}
                      {kind === 'break'
                        ? text.tt('breakAfter', 'Break after {{name}}', { name: chosenBlock.name })
                        : text.tt('periodAfter', 'Period after {{name}}', { name: chosenBlock.name })}
                    </button>
                  ))}
                </span>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(chosenBlock.id)}
                  className={cn('min-h-11 px-1 text-sm font-medium text-[rgb(var(--state-danger-fg))]', focusRing)}
                >
                  {text.tt('remove', 'Remove')}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
