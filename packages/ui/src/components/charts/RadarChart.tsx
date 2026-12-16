import { useId, type ReactNode } from 'react'
import { cn } from '../../utils'

export interface RadarSubject {
  /** Stable key, e.g. the course id. */
  id: string
  label: string
  /** The student's percentage, 0–100. */
  value: number
  /** The comparison (class average or last term), 0–100; omitted when unknown. */
  compare?: number | null
}

export interface RadarChartProps {
  subjects: readonly RadarSubject[]
  /** Legend name of the student's series, e.g. "Aarav". */
  valueLabel: string
  /** Legend name of the comparison, e.g. "Class average". Omit when there is none. */
  compareLabel?: string
  /** One plain sentence that says what the chart shows; read by screen readers too. */
  summary: ReactNode
  /** Formats a percentage for labels and the hidden table. */
  formatValue?: (value: number) => string
  /** Above this many subjects the chart becomes a ranked bar list. */
  maxSpokes?: number
  /** Largest drawn size in px; the chart scales down to its container. */
  size?: number
  /** Shown instead of the chart when there are no subjects. */
  empty?: ReactNode
  className?: string
}

const STUDENT = 'rgb(var(--tint))'
const COMPARE = 'rgb(var(--chart-cat-2))'
const RINGS = [25, 50, 75, 100]

const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0))

/**
 * A student's marks per subject against a comparison, as a spider chart.
 * The student is the solid tint shape; the comparison is violet and dashed,
 * so the two never rely on colour alone. Past `maxSpokes` subjects a radar
 * gets unreadable, so the same data is drawn as a ranked bar list.
 */
export function RadarChart({
  subjects,
  valueLabel,
  compareLabel,
  summary,
  formatValue = (v) => `${Math.round(v)}%`,
  maxSpokes = 8,
  size = 320,
  empty,
  className,
}: RadarChartProps) {
  const titleId = useId()
  const hasCompare = !!compareLabel && subjects.some((s) => s.compare != null)
  if (subjects.length === 0) return <>{empty ?? null}</>

  if (subjects.length < 3 || subjects.length > maxSpokes) {
    return (
      <figure className={cn('space-y-3', className)} aria-labelledby={titleId}>
        <figcaption id={titleId} className="text-sm text-[rgb(var(--text-secondary))]">{summary}</figcaption>
        <Legend valueLabel={valueLabel} compareLabel={hasCompare ? compareLabel : undefined} />
        <RankedBars subjects={subjects} formatValue={formatValue} compareLabel={hasCompare ? compareLabel : undefined} />
      </figure>
    )
  }

  const pad = 56
  const view = 200 + pad * 2
  const c = view / 2
  const r = 100
  const angle = (i: number) => (Math.PI * 2 * i) / subjects.length - Math.PI / 2
  const point = (i: number, pct: number) => {
    const d = (clamp(pct) / 100) * r
    return [c + d * Math.cos(angle(i)), c + d * Math.sin(angle(i))] as const
  }
  const shape = (pick: (s: RadarSubject) => number) =>
    subjects.map((s, i) => point(i, pick(s)).map((n) => n.toFixed(1)).join(',')).join(' ')

  return (
    <figure className={cn('space-y-3', className)} aria-labelledby={titleId}>
      <figcaption id={titleId} className="text-sm text-[rgb(var(--text-secondary))]">{summary}</figcaption>
      <Legend valueLabel={valueLabel} compareLabel={hasCompare ? compareLabel : undefined} />
      <svg viewBox={`0 0 ${view} ${view}`} className="mx-auto block h-auto w-full" style={{ maxWidth: size }} aria-hidden="true">
        {RINGS.map((ring) => (
          <polygon
            key={ring}
            points={subjects.map((_, i) => point(i, ring).join(',')).join(' ')}
            fill="none"
            stroke="rgb(var(--border-primary))"
            strokeWidth={ring === 100 ? 1 : 0.75}
          />
        ))}
        {subjects.map((s, i) => {
          const [x, y] = point(i, 100)
          const [lx0, ly0] = point(i, 112)
          const anchor = Math.abs(lx0 - c) < 4 ? 'middle' : lx0 > c ? 'start' : 'end'
          const lx = anchor === 'middle' ? lx0 : lx0 + (anchor === 'start' ? 4 : -4)
          // Labels straight above or below the centre sit clear of the outer ring.
          const ly = anchor === 'middle' ? ly0 + (ly0 < c ? -6 : 6) : ly0
          return (
            <g key={s.id}>
              <line x1={c} y1={c} x2={x} y2={y} stroke="rgb(var(--border-primary))" strokeWidth={0.75} />
              <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" fontSize={14} fill="rgb(var(--text-secondary))">
                {s.label}
              </text>
            </g>
          )
        })}
        {hasCompare && (
          <polygon
            points={shape((s) => s.compare ?? 0)}
            fill="none"
            stroke={COMPARE}
            strokeWidth={2}
            strokeDasharray="5 4"
            strokeLinejoin="round"
          />
        )}
        <polygon points={shape((s) => s.value)} fill={STUDENT} fillOpacity={0.18} stroke={STUDENT} strokeWidth={2} strokeLinejoin="round" />
        {subjects.map((s, i) => {
          const [x, y] = point(i, s.value)
          return (
            <circle key={s.id} cx={x} cy={y} r={4} fill={STUDENT} stroke="rgb(var(--background-primary))" strokeWidth={2}>
              <title>{`${s.label}: ${formatValue(s.value)}${hasCompare && s.compare != null ? ` · ${compareLabel} ${formatValue(s.compare)}` : ''}`}</title>
            </circle>
          )
        })}
      </svg>
      <ValuesTable subjects={subjects} valueLabel={valueLabel} compareLabel={hasCompare ? compareLabel : undefined} formatValue={formatValue} />
    </figure>
  )
}

function Legend({ valueLabel, compareLabel }: { valueLabel: string; compareLabel?: string }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]" aria-hidden="true">
      <li className="flex items-center gap-1.5">
        <span className="h-0.5 w-4 rounded-full bg-[rgb(var(--tint))]" />
        {valueLabel}
      </li>
      {compareLabel && (
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed border-[rgb(var(--chart-cat-2))]" />
          {compareLabel}
        </li>
      )}
    </ul>
  )
}

function RankedBars({ subjects, formatValue, compareLabel }: { subjects: readonly RadarSubject[]; formatValue: (v: number) => string; compareLabel?: string }) {
  const hasCompare = !!compareLabel
  const ranked = [...subjects].sort((a, b) => b.value - a.value)
  return (
    <ul className="space-y-2">
      {ranked.map((s) => (
        <li key={s.id} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-[rgb(var(--text-primary))]">{s.label}</span>
          <span className="relative h-2 rounded-full bg-[rgb(var(--background-tertiary))]">
            {/* allow-presentation-style: the bar's length is the mark */}
            <span className="absolute inset-y-0 left-0 rounded-full bg-[rgb(var(--tint))]" style={{ width: `${clamp(s.value)}%` }} />
            {hasCompare && s.compare != null && (
              // allow-presentation-style: the tick sits at the comparison's mark
              <span className="absolute -inset-y-1 w-0.5 rounded-full bg-[rgb(var(--chart-cat-2))]" style={{ left: `calc(${clamp(s.compare)}% - 1px)` }} aria-hidden="true" />
            )}
          </span>
          <span className="tabular-nums text-[rgb(var(--text-secondary))]">
            {formatValue(s.value)}
            {hasCompare && s.compare != null && <span className="sr-only">{`, ${compareLabel} ${formatValue(s.compare)}`}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ValuesTable({ subjects, valueLabel, compareLabel, formatValue }: { subjects: readonly RadarSubject[]; valueLabel: string; compareLabel?: string; formatValue: (v: number) => string }) {
  return (
    <table className="sr-only">
      <thead>
        <tr>
          <th scope="col" />
          <th scope="col">{valueLabel}</th>
          {compareLabel && <th scope="col">{compareLabel}</th>}
        </tr>
      </thead>
      <tbody>
        {subjects.map((s) => (
          <tr key={s.id}>
            <th scope="row">{s.label}</th>
            <td>{formatValue(s.value)}</td>
            {compareLabel && <td>{s.compare != null ? formatValue(s.compare) : ''}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
