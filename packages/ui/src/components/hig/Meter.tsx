/**
 * Meter — a single quantity against its whole (#717 F0b): fees collected, a
 * year's days gone. Optional gaps split the track (terms on a year) and a
 * marker shows where "Today" sits. The accessible name carries the numbers.
 */
import { cn } from '../../utils'
import { markColor, type MarkTone } from './tones'

export interface MeterProps {
  value: number
  max: number
  tone: MarkTone
  /** Boundaries, in the units of `max`, where the track shows a small gap. */
  segments?: readonly number[]
  /** A tick with a visible label, e.g. "Today". */
  marker?: { at: number; label: string }
  /** Accessible name, e.g. "Term 2: 64 of 120 days". */
  label: string
  /** @default 'md' */
  size?: 'sm' | 'md'
  className?: string
}

const pct = (n: number, max: number) => (max > 0 ? (Math.min(Math.max(n, 0), max) / max) * 100 : 0)

export function Meter({ value, max, tone, segments, marker, label, size = 'md', className }: MeterProps) {
  const filled = pct(value, max)
  const bounds =
    max > 0 ? [...new Set((segments ?? []).map((s) => pct(s, max)).filter((p) => p > 0 && p < 100))].sort((a, b) => a - b) : []
  const edges = [0, ...bounds, 100]
  const parts = edges.slice(1).map((end, i) => ({ start: edges[i], end }))
  const at = marker && max > 0 ? pct(marker.at, max) : null

  return (
    <div role="img" aria-label={label} className={cn('relative w-full', marker && 'pb-5', className)}>
      <div className={cn('relative w-full', size === 'sm' ? 'h-1.5' : 'h-2.5')}>
        {parts.map(({ start, end }, i) => {
          const inset = (edge: number) => (edge === 0 || edge === 100 ? '0px' : '1.5px')
          const fill = end <= filled ? 100 : start >= filled ? 0 : ((filled - start) / (end - start)) * 100
          return (
            <span
              key={start}
              data-segment={i}
              className="absolute inset-y-0 overflow-hidden rounded-full bg-[rgb(var(--track))]"
              style={{
                left: `calc(${start}% + ${inset(start)})`,
                width: `calc(${end - start}% - ${inset(start)} - ${inset(end)})`,
              }}
            >
              {fill > 0 && (
                <span
                  // allow-presentation-style: fill width is the measured share; colour is the tone mark token
                  data-fill=""
                  className="absolute inset-y-0 start-0 rounded-full"
                  style={{ width: `${Number(fill.toFixed(3))}%`, backgroundColor: markColor(tone) }}
                />
              )}
            </span>
          )
        })}
      </div>
      {marker && at !== null && (
        <span
          data-marker=""
          className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
          style={{ left: `${at}%` }}
        >
          <span className={cn('w-0.5 rounded-full bg-[rgb(var(--text-primary))]', size === 'sm' ? 'h-3 -mt-0.75' : 'h-4 -mt-0.75')} />
          <span className="mt-0.5 whitespace-nowrap text-xs font-semibold text-[rgb(var(--text-secondary))]">
            {marker.label}
          </span>
        </span>
      )}
    </div>
  )
}
