/**
 * Sparkline — a word-sized trend line (#717 F0b): no axes, no grid, the last
 * point marked. Hand-drawn SVG; fewer than two values draw nothing.
 */
import { cn } from '../../utils'
import { markColor, type MarkTone } from './tones'

export interface SparklineProps {
  values: readonly number[]
  tone: MarkTone
  /** Dot on the latest value. @default true */
  highlightLast?: boolean
  /** Accessible name, e.g. "Attendance this week, rising to 94%". */
  label: string
  /** @default 64 */
  width?: number
  /** @default 20 */
  height?: number
  className?: string
}

export function Sparkline({ values, tone, highlightLast = true, label, width = 64, height = 20, className }: SparklineProps) {
  const finite = values.filter((v) => Number.isFinite(v))
  if (finite.length < 2) return null

  const pad = 2.5
  const min = Math.min(...finite)
  const range = Math.max(...finite) - min
  const points = finite.map((v, i) => {
    const x = pad + (i / (finite.length - 1)) * (width - pad * 2)
    const y = range === 0 ? height / 2 : pad + (1 - (v - min) / range) * (height - pad * 2)
    return [Number(x.toFixed(2)), Number(y.toFixed(2))] as const
  })
  const color = markColor(tone)
  const [lastX, lastY] = points[points.length - 1]

  return (
    <svg
      role="img"
      aria-label={label}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn('shrink-0 overflow-visible', className)}
    >
      <polyline
        points={points.map(([x, y]) => `${x},${y}`).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {highlightLast && <circle data-last="" cx={lastX} cy={lastY} r={2.25} fill={color} />}
    </svg>
  )
}
