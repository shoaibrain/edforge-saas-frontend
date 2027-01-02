/**
 * The morning as a line: each face lands at the minute its owner first tapped
 * in, stacking where people arrive together. A whole school is bars instead.
 */
import { cn, useIsPhone, useMediaQuery } from '@edforge/ui'
import { gateStacks, type GateTap } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'

export interface GateLineProps {
  taps: readonly GateTap[]
  from: number
  to: number
  /** The start line, when the school has one; its words sit before it unless `after` says otherwise. */
  due: { at: number; label: string; after?: boolean } | null
  ticks: readonly number[]
  time: (minutes: number) => string
  /** The chart in words, for a screen reader. */
  label: string
  /** Counts per five minutes instead of faces. */
  bars?: boolean
}

export function GateLine({ taps, from, to, due, ticks, time, label, bars = false }: GateLineProps) {
  const phone = useIsPhone()
  const wide = useMediaQuery('(min-width: 1280px)')
  const width = bars || !phone ? 5 : 10
  const stacks = gateStacks(taps, from, width)
  const size = phone ? 16 : wide ? 24 : 20
  const step = size - (phone ? 3 : 4)
  const tallest = Math.max(0, ...stacks.map((s) => s.taps.length))
  const share = (minutes: number) => (minutes - from) / (to - from)
  const pc = (minutes: number) => `${(share(minutes) * 100).toFixed(2)}%`
  // Wider than a phone, whoever came late is named above their face; a near neighbour's name steps up.
  const tags: { tap: GateTap; at: number; bottom: number; end: boolean }[] = []
  if (!bars && !phone) {
    let last = -1
    let lift = 0
    for (const s of stacks)
      s.taps.forEach((tap, i) => {
        if (!tap.late) return
        const x = share(s.at)
        lift = x - last < 0.22 && !lift ? 22 : 0
        last = x
        tags.push({ tap, at: s.at, bottom: i * step + size + 8 + lift, end: x > 0.8 })
      })
  }
  const height = bars ? (phone ? 130 : 160) : Math.max((tallest - 1) * step + size + 34, ...tags.map((tag) => tag.bottom + 52), phone ? 120 : 140)
  return (
    <div role="img" aria-label={label} className="relative mt-6.5">
      <div className="relative border-b-[1.5px] border-[rgb(var(--text-tertiary))]" style={{ height }}>
        {bars
          ? stacks.map((s) => {
              const late = s.taps.some((tap) => tap.late)
              return (
                <span
                  key={s.at}
                  data-late={late || undefined}
                  className={cn('absolute bottom-0 w-2.25 -translate-x-1/2 rounded-t-[3px] lg:w-5.5', late ? 'bg-[rgb(var(--state-warning-mark))]' : 'bg-[rgb(var(--text-secondary))]')}
                  style={{ left: pc(s.at), height: Math.round((s.taps.length / tallest) * (height - (phone ? 25 : 20))) }}
                />
              )
            })
          : stacks.flatMap((s) =>
              s.taps.map((tap, i) => (
                <span
                  key={tap.id}
                  data-clarity-mask="true"
                  data-late={tap.late || undefined}
                  className={cn(
                    'absolute flex -translate-x-1/2 rounded-full',
                    // A late face takes a second ring round the gap, as drawn.
                    tap.late ? 'shadow-[0_0_0_2px_rgb(var(--background-secondary)),0_0_0_3.5px_rgb(var(--state-warning-mark))]' : 'ring-[1.5px] ring-background-secondary',
                  )}
                  // allow-presentation-style: a tap's place on the time line and its face size are data.
                  style={{ left: pc(s.at), bottom: i * step + 4, width: size, height: size, fontSize: Math.round(size * 0.375) }}
                >
                  <StaffAvatar decorative name={tap.name} staffId={tap.id} photoUrl={tap.photoUrl} size="xs" className="h-full w-full text-[length:inherit]" />
                </span>
              )),
            )}
        {tags.map((tag) => (
          <span
            key={tag.tap.id}
            aria-hidden="true"
            data-clarity-mask="true"
            className={cn('absolute z-1 whitespace-nowrap text-phone-footnote font-semibold leading-4.5 text-[rgb(var(--state-warning-fg))]', tag.end ? '-translate-x-[88%]' : '-translate-x-1/2')}
            // allow-presentation-style: a late tap's place on the time line is data.
            style={{ left: pc(tag.at), bottom: tag.bottom }}
          >
            {tag.tap.name.split(' ')[0]} <small className="text-phone-footnote font-normal leading-4.5 text-text-secondary">{time(tag.tap.in)}</small>
          </span>
        ))}
        {due && (
          <span className="absolute -bottom-1.5 -top-6.5 w-0 border-l-[1.5px] border-dashed border-[rgb(var(--text-primary))]" style={{ left: pc(due.at) }}>
            <span className={cn('absolute top-0 whitespace-nowrap text-phone-footnote font-semibold leading-4.5 text-text-primary', due.after ? 'left-1.5' : 'right-1.5')}>{due.label}</span>
          </span>
        )}
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-5 text-xs leading-4 tabular-nums text-text-secondary">
        {ticks.map((m, i) => (
          <span key={m} className={cn('absolute whitespace-nowrap', m === from ? '' : i === ticks.length - 1 && m === to ? '-translate-x-full' : '-translate-x-1/2')} style={{ left: pc(m) }}>
            {time(m)}
          </span>
        ))}
      </div>
    </div>
  )
}
