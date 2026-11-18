/**
 * A policy's letter scale on one 0–100% ruler: a segment per letter, passing
 * letters teal and failing ones red, the pass mark as a line, gaps left
 * empty so they show.
 */
import { cn } from '@edforge/ui'
import type { LetterBand } from '../../../lib/school/policy'

export function ScaleRuler({ bands, passMark, label, passLabel }: { bands: readonly LetterBand[]; passMark: number | null; label: string; passLabel: string }) {
  const ticks = [...new Set([0, ...bands.map((b) => Math.round(b.min)), 100])].sort((a, b) => a - b)
  return (
    <figure aria-label={label} className="flex flex-col gap-1.5">
      {passMark !== null && (
        <div className="relative h-4" aria-hidden="true">
          <span className="absolute -translate-x-1/2 whitespace-nowrap rounded bg-[rgb(var(--crayon-red-soft))] px-1.5 text-2xs font-semibold text-[rgb(var(--crayon-red-ink))]" style={{ left: `${Math.min(92, Math.max(8, passMark))}%` }}>
            {passLabel}
          </span>
        </div>
      )}
      <div className="relative h-9 overflow-hidden rounded-lg bg-[rgb(var(--background-tertiary))]">
        {bands.map((b) => (
          <span
            key={`${b.letter}-${b.min}`}
            title={`${b.letter}: ${b.min}–${b.max}%`}
            className={cn(
              'absolute inset-y-0 grid place-items-center border-r-2 border-[rgb(var(--background-secondary))] text-xs font-bold',
              b.passing ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
            )}
            style={{ left: `${b.min}%`, width: `${Math.max(0, Math.min(100, b.max) - b.min + 0.01)}%` }}
          >
            {b.max - b.min >= 6 ? b.letter : ''}
          </span>
        ))}
        {passMark !== null && <span className="absolute inset-y-0 border-l-2 border-[rgb(var(--crayon-red-ink))]" style={{ left: `${passMark}%` }} aria-hidden="true" />}
      </div>
      <div className="relative h-4 text-2xs tabular-nums text-[rgb(var(--text-tertiary))]" aria-hidden="true">
        {ticks.map((v) => (
          <span key={v} className={cn('absolute', v === 0 ? '' : v === 100 ? '-translate-x-full' : '-translate-x-1/2')} style={{ left: `${v}%` }}>
            {v}
          </span>
        ))}
      </div>
    </figure>
  )
}
