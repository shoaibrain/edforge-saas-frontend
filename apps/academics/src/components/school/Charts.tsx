/**
 * Small, accessible charts for the school-wide tabs. One axis each, bars
 * start at zero, the pass mark is drawn as a line, and every mark has a
 * readout on hover or focus. Colour is never the only signal: values are
 * written next to the marks.
 */
import { useState } from 'react'
import { cn } from '@edforge/ui'

export interface BarItem {
  key: string
  label: string
  value: number | null
  note?: string
  /** Lighter bar, e.g. pre-primary shown without pass or fail. */
  muted?: boolean
  chip?: string
}

/** Horizontal bars on a 0–100% scale with the pass mark as a dashed line. */
export function PercentBars({ items, passMark, label, passLabel }: { items: readonly BarItem[]; passMark: number | null; label: string; passLabel: string }) {
  return (
    <figure aria-label={label} className="flex flex-col gap-2">
      <div className="relative ml-28 h-4 text-2xs text-[rgb(var(--text-tertiary))]" aria-hidden="true">
        {[0, 50, 75, 100].map((v) => (
          <span key={v} className="absolute -translate-x-1/2" style={{ left: `${v}%` }}>{v === 100 ? '100%' : v}</span>
        ))}
        {passMark !== null && (
          <span className="absolute -translate-x-1/2 font-semibold text-[rgb(var(--crayon-red-ink))]" style={{ left: `${passMark}%` }}>{passLabel}</span>
        )}
      </div>
      <ul className="flex flex-col gap-1.5">
        {items.map((it) => (
          <li key={it.key} className="flex items-center gap-3 text-sm">
            <span className="flex w-25 flex-none items-center justify-end gap-1.5 truncate text-right text-[rgb(var(--text-secondary))]">
              {it.label}
              {it.chip && <span className="rounded bg-[rgb(var(--background-tertiary))] px-1 text-2xs font-semibold">{it.chip}</span>}
            </span>
            <span className="relative h-5 flex-1 rounded bg-[rgb(var(--background-tertiary)/0.6)]" title={it.value === null ? it.note : `${it.label}: ${it.value}%${it.note ? ` · ${it.note}` : ''}`}>
              {it.value !== null && (
                <span
                  className={cn(
                    'absolute inset-y-0 left-0 rounded',
                    it.muted ? 'bg-[rgb(var(--crayon-violet)/0.4)]' : passMark !== null && it.value < passMark ? 'bg-[rgb(var(--crayon-red))]' : 'bg-[rgb(var(--crayon-violet))]',
                  )}
                  style={{ width: `${Math.max(0, Math.min(100, it.value))}%` }}
                />
              )}
              {passMark !== null && <span className="absolute inset-y-0 border-l border-dashed border-[rgb(var(--crayon-red-ink))]" style={{ left: `${passMark}%` }} aria-hidden="true" />}
            </span>
            <span className="w-40 flex-none truncate tabular-nums">
              <b className="font-semibold text-[rgb(var(--text-primary))]">{it.value === null ? '—' : `${it.value}%`}</b>
              {it.note && <span className="text-[rgb(var(--text-tertiary))]"> · {it.note}</span>}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

export interface LetterColumn {
  letter: string
  range: string
  count: number
  passing: boolean
}

/** One column per letter, best on the left, with a divider at the pass mark. */
export function LetterColumns({ letters, label, passLabel, muted }: { letters: readonly LetterColumn[]; label: string; passLabel: string; muted?: boolean }) {
  const max = Math.max(1, ...letters.map((l) => l.count))
  const firstFail = letters.findIndex((l) => !l.passing)
  return (
    <figure aria-label={label} className="flex items-end gap-1.5">
      {letters.map((l, i) => (
        <div key={l.letter} className="flex flex-1 items-end gap-1.5">
          {i === firstFail && i > 0 && (
            <span className="relative flex h-36 flex-none flex-col items-center border-l-2 border-dashed border-[rgb(var(--crayon-red-ink))]" aria-hidden="true">
              <span className="absolute -top-5 whitespace-nowrap text-2xs font-semibold text-[rgb(var(--crayon-red-ink))]">{passLabel}</span>
            </span>
          )}
          <div className="flex flex-1 flex-col items-center gap-1" title={`${l.letter} (${l.range}): ${l.count}`}>
            <span className="text-sm font-semibold tabular-nums text-[rgb(var(--text-primary))]">{l.count}</span>
            <span className="flex h-28 w-full items-end">
              <span
                className={cn(
                  'block w-full rounded-t',
                  muted ? 'bg-[rgb(var(--crayon-violet)/0.4)]' : l.passing ? 'bg-[rgb(var(--crayon-teal))]' : 'bg-[rgb(var(--crayon-red))]',
                )}
                style={{ height: `${l.count === 0 ? 0 : Math.max(4, (l.count / max) * 100)}%` }}
              />
            </span>
            <b className="text-sm font-bold text-[rgb(var(--text-primary))]">{l.letter}</b>
            <span className="text-2xs tabular-nums text-[rgb(var(--text-tertiary))]">{l.range}</span>
          </div>
        </div>
      ))}
    </figure>
  )
}

export interface ScatterPoint {
  key: string
  x: number
  y: number
  label: string
  muted?: boolean
}

/** Points on two 0–100% scales, with reference lines; hover or focus a point to read it. */
export function ScatterPlot({ points, xLine, yLine, label, xLabel, yLabel }: { points: readonly ScatterPoint[]; xLine: number | null; yLine: number | null; label: string; xLabel: string; yLabel: string }) {
  const [active, setActive] = useState<ScatterPoint | null>(null)
  const W = 400
  const H = 220
  const P = 28
  const sx = (x: number) => P + (x / 100) * (W - P * 2)
  const sy = (y: number) => H - P - (y / 100) * (H - P * 2)
  return (
    <figure aria-label={label} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="group" aria-label={label}>
        {[0, 50, 100].map((v) => (
          <g key={v} className="text-[rgb(var(--text-tertiary))]">
            <line x1={P} x2={W - P} y1={sy(v)} y2={sy(v)} stroke="rgb(var(--border-secondary))" />
            <text x={P - 4} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="currentColor">{v}</text>
            <text x={sx(v)} y={H - P + 12} textAnchor="middle" fontSize="9" fill="currentColor">{v}%</text>
          </g>
        ))}
        {xLine !== null && <line x1={sx(xLine)} x2={sx(xLine)} y1={P} y2={H - P} stroke="rgb(var(--crayon-gold-ink))" strokeDasharray="3 3" />}
        {yLine !== null && <line x1={P} x2={W - P} y1={sy(yLine)} y2={sy(yLine)} stroke="rgb(var(--crayon-red-ink))" strokeDasharray="3 3" />}
        {points.map((p) => (
          <circle
            key={p.key}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={5}
            tabIndex={0}
            role="img"
            aria-label={p.label}
            fill={p.muted ? 'rgb(var(--crayon-violet) / 0.45)' : 'rgb(var(--crayon-violet))'}
            stroke="rgb(var(--background-secondary))"
            strokeWidth={2}
            onMouseEnter={() => setActive(p)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(p)}
            onBlur={() => setActive(null)}
          />
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between text-2xs text-[rgb(var(--text-tertiary))]">
        <span>{yLabel}</span>
        <span>{xLabel}</span>
      </figcaption>
      {active && (
        <span role="status" className="pointer-events-none absolute right-2 top-2 rounded-lg bg-[rgb(var(--background-primary))] px-2.5 py-1.5 text-xs font-semibold text-[rgb(var(--text-primary))] shadow-md">
          {active.label}
        </span>
      )}
    </figure>
  )
}

export interface TrendPoint {
  key: string
  label: string
  value: number | null
}

/** A line over recent days on a zoomed percent scale, with a reference line; each point reads out on hover or focus. */
export function TrendLine({ points, line, min, label, lineLabel }: { points: readonly TrendPoint[]; line: number; min: number; label: string; lineLabel: string }) {
  const [active, setActive] = useState<TrendPoint | null>(null)
  const W = 520
  const H = 160
  const P = 24
  const sx = (i: number) => P + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - P * 2))
  const sy = (v: number) => H - P - ((Math.max(min, v) - min) / (100 - min)) * (H - P * 2)
  const valued = points.map((p, i) => ({ ...p, i })).filter((p) => p.value !== null) as (TrendPoint & { i: number; value: number })[]
  const path = valued.map((p, j) => `${j === 0 ? 'M' : 'L'}${sx(p.i)},${sy(p.value)}`).join(' ')
  return (
    <figure aria-label={label} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="group" aria-label={label}>
        {[min, line, 100].map((v) => (
          <g key={v} className="text-[rgb(var(--text-tertiary))]">
            <line x1={P} x2={W - P} y1={sy(v)} y2={sy(v)} stroke={v === line ? 'rgb(var(--crayon-gold-ink))' : 'rgb(var(--border-secondary))'} strokeDasharray={v === line ? '4 3' : undefined} />
            <text x={P - 4} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="currentColor">{v}</text>
          </g>
        ))}
        <text x={W - P} y={sy(line) - 4} textAnchor="end" fontSize="9" fill="rgb(var(--crayon-gold-ink))">{lineLabel}</text>
        <path d={path} fill="none" stroke="rgb(var(--crayon-blue))" strokeWidth={2} />
        {valued.map((p) => (
          <circle
            key={p.key}
            cx={sx(p.i)}
            cy={sy(p.value)}
            r={4}
            tabIndex={0}
            role="img"
            aria-label={`${p.label}: ${p.value}%`}
            fill={p.value < line ? 'rgb(var(--crayon-red))' : 'rgb(var(--crayon-blue))'}
            stroke="rgb(var(--background-secondary))"
            strokeWidth={2}
            onMouseEnter={() => setActive(p)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(p)}
            onBlur={() => setActive(null)}
          />
        ))}
      </svg>
      {active && (
        <span role="status" className="pointer-events-none absolute right-2 top-2 rounded-lg bg-[rgb(var(--background-primary))] px-2.5 py-1.5 text-xs font-semibold text-[rgb(var(--text-primary))] shadow-md">
          {active.label}: {active.value}%
        </span>
      )}
    </figure>
  )
}

/** One dot per row on a zoomed percent scale (a dot plot, so it need not start at zero), with a reference line. */
export function DotRows({ items, min, line, label, lineLabel }: { items: readonly { key: string; label: string; value: number; note?: string }[]; min: number; line: number; label: string; lineLabel: string }) {
  const pos = (v: number) => `${((Math.max(min, Math.min(100, v)) - min) / (100 - min)) * 100}%`
  return (
    <figure aria-label={label} className="flex flex-col gap-1.5">
      <div className="relative ml-24 mr-14 h-4 text-2xs text-[rgb(var(--text-tertiary))]" aria-hidden="true">
        {[min, line, 100].map((v) => (
          <span key={v} className={cn('absolute -translate-x-1/2', v === line && 'font-semibold text-[rgb(var(--crayon-gold-ink))]')} style={{ left: pos(v) }}>{v === line ? lineLabel : `${v}%`}</span>
        ))}
      </div>
      <ul className="flex flex-col gap-1.5">
        {items.map((it) => (
          <li key={it.key} className="flex items-center gap-3 text-sm" title={`${it.label}: ${it.value}%${it.note ? ` · ${it.note}` : ''}`}>
            <span className="w-21 flex-none truncate text-right text-[rgb(var(--text-secondary))]">{it.label}</span>
            <span className="relative h-5 flex-1">
              <span className="absolute inset-x-0 top-1/2 h-px bg-[rgb(var(--border-secondary))]" aria-hidden="true" />
              <span className="absolute inset-y-0 border-l border-dashed border-[rgb(var(--crayon-gold-ink))]" style={{ left: pos(line) }} aria-hidden="true" />
              <span className={cn('absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[rgb(var(--background-secondary))]', it.value < line ? 'bg-[rgb(var(--crayon-red))]' : 'bg-[rgb(var(--crayon-blue))]')} style={{ left: pos(it.value) }} />
            </span>
            <b className="w-11 flex-none text-right font-semibold tabular-nums text-[rgb(var(--text-primary))]">{it.value}%</b>
          </li>
        ))}
      </ul>
    </figure>
  )
}
