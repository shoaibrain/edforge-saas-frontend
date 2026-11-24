/**
 * AttendanceTrendCard — V2
 *
 * 30-day attendance rate area chart with the low-attendance threshold line,
 * custom HTML legend, and V2 token-based styling.
 */

import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts'
import { ArrowRight } from 'lucide-react'
import { LOW_ATTENDANCE_THRESHOLD, LOW_ATTENDANCE_WINDOW_DAYS } from '@edforge/config/attendance'
import { localDigits, schoolDateParts } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useV2ChartColors } from '@edforge/ui'
import { formatRate, type TrendPoint } from '../../hooks/useHomeData'

// ============================================================================
// SKELETON
// ============================================================================

function TrendSkeleton() {
  return (
    <div style={{ height: 148 }} className="flex flex-col justify-end gap-1 px-2">
      <div className="flex items-end gap-1 h-full">
        {Array.from({ length: 15 }).map((_, i) => (
          <div
            key={i}
            className="flex-1 rounded-t v2-skeleton-pulse bg-[rgb(var(--background-tertiary))]"
            style={{ height: `${30 + Math.random() * 50}%` }}
          />
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// TOOLTIP
// ============================================================================

function ChartTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload: TrendPoint }> }) {
  const { t, i18n } = useTranslation('dashboard')
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  const language = i18n.language
  const day = schoolDateParts(point.date, 'weekday', { language, secondary: true })
  return (
    <div className="rounded-md shadow-lg px-3 py-2 border text-xs bg-[rgb(var(--background-tertiary))] border-[rgb(var(--border-primary)/0.35)]">
      <p className="text-[rgb(var(--text-tertiary))]">{day ? [day.primary, day.secondary].filter(Boolean).join(' · ') : point.date}</p>
      <p className="font-semibold mt-0.5 text-[rgb(var(--text-primary))]">
        {formatRate(point.rate, language)}%
      </p>
      <p className="mt-0.5 text-[rgb(var(--text-tertiary))]">
        {t('homeV2.trend.present', { present: localDigits(point.present, language), total: localDigits(point.total, language) })}
      </p>
    </div>
  )
}

// ============================================================================
// COMPONENT
// ============================================================================

interface AttendanceTrendCardProps {
  chartData: TrendPoint[]
  summary: { min: number; max: number; avg: number } | null
  isLoading: boolean
  /** When true, render only the legend + chart (no card chrome / title / footer)
   *  so a WidgetCard can frame it. */
  bare?: boolean
}

/** Reusable footer link → the attendance view (also usable as a WidgetCard footer). */
export function AttendanceTrendFooter() {
  const { t } = useTranslation('dashboard')
  return (
    <Link
      to="/academics/$"
      params={{ _splat: 'classrooms?tab=attendance' }}
      className="inline-flex items-center gap-1.5 text-xs font-medium transition-opacity hover:opacity-80 text-[rgb(var(--crayon-teal-ink))]"
    >
      {t('homeV2.trend.viewAttendance')}
      <ArrowRight className="w-3 h-3" />
    </Link>
  )
}

export function AttendanceTrendCard({
  chartData,
  summary,
  isLoading,
  bare,
}: AttendanceTrendCardProps) {
  const colors = useV2ChartColors()
  const { t, i18n } = useTranslation('dashboard')
  const language = i18n.language
  const threshold = localDigits(LOW_ATTENDANCE_THRESHOLD, language)
  const days = localDigits(LOW_ATTENDANCE_WINDOW_DAYS, language)

  const srSummary = useMemo(
    () =>
      summary
        ? t('homeV2.trend.summary', {
            min: formatRate(summary.min, language),
            max: formatRate(summary.max, language),
            avg: formatRate(summary.avg, language),
            days,
            threshold,
          })
        : '',
    [summary, t, language, days, threshold],
  )

  const legend = (
    <div className="flex items-center gap-4">
      {/* Actual swatch */}
      <div className="flex items-center gap-1.5">
        <div className="rounded-sm w-2 h-0.5 bg-[rgb(var(--crayon-teal))]" />
        <span className="text-xs text-[rgb(var(--text-disabled))]">
          {t('homeV2.trend.actual')}
        </span>
      </div>
      {/* Target swatch */}
      <div className="flex items-center gap-1.5">
        <div
          style={{
            width: 8,
            height: 0,
            borderTop: `1px dashed ${colors.threshold}`,
          }}
        />
        <span className="text-xs text-[rgb(var(--text-disabled))]">
          {t('homeV2.trend.target', { threshold })}
        </span>
      </div>
      {/* Average */}
      {summary && (
        <span className="text-xs font-semibold text-[rgb(var(--crayon-teal-ink))]">
          {t('homeV2.trend.avg', { avg: formatRate(summary.avg, language) })}
        </span>
      )}
    </div>
  )

  const chartRegion = (
    <div className="flex-1 min-h-0">
      {isLoading ? (
        <TrendSkeleton />
      ) : chartData.length === 0 ? (
        <div
          // allow-presentation-style: fixed 148px empty-state height (matches chart)
          className="flex items-center justify-center text-sm text-[rgb(var(--text-tertiary))]"
          style={{ height: 148 }}
        >
          {t('homeV2.trend.noData')}
        </div>
      ) : (
        <figure
          role="img"
          aria-label={t('homeV2.trend.chartLabel', { days })}
          aria-describedby="home-v2-trend-desc"
        >
          <figcaption id="home-v2-trend-desc" className="sr-only">
            {srSummary}
          </figcaption>
          <ResponsiveContainer width="100%" height={148}>
            <AreaChart
              data={chartData}
              margin={{ top: 4, right: 8, left: -16, bottom: 0 }}
            >
              <defs>
                <linearGradient id="v2AttGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={colors.line} stopOpacity={0.08} />
                  <stop offset="95%" stopColor={colors.line} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={colors.grid}
                vertical={false}
              />
              <XAxis
                dataKey="displayDate"
                tick={{ fontSize: 10, fill: colors.tick }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[40, 110]}
                tick={{ fontSize: 10, fill: colors.tick }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${localDigits(v, language)}%`}
              />
              <Tooltip content={<ChartTooltip />} />
              <ReferenceLine
                y={LOW_ATTENDANCE_THRESHOLD}
                stroke={colors.threshold}
                strokeDasharray="4 4"
                strokeWidth={1}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke={colors.line}
                strokeWidth={1.5}
                fill="url(#v2AttGradient)"
                dot={{
                  r: 2.5,
                  fill: colors.line,
                  stroke: colors.pointBorder,
                  strokeWidth: 1.5,
                }}
                activeDot={{
                  r: 4,
                  fill: colors.line,
                  stroke: colors.pointBorder,
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </figure>
      )}
    </div>
  )

  if (bare) {
    return (
      <div className="flex flex-col">
        <div className="mb-3 flex justify-end">{legend}</div>
        {chartRegion}
      </div>
    )
  }

  return (
    <div
      // allow-presentation-style: card padding (18px) is off the 4px scale
      className="rounded-xl border flex flex-col bg-[rgb(var(--background-secondary))] border-[rgb(var(--border-primary)/0.35)]"
      style={{ padding: 18 }}
    >
      {/* Custom HTML legend */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-medium text-[rgb(var(--text-secondary))]">
            {t('homeV2.trend.attendanceTrend')}
          </h3>
          <p className="text-xs mt-0.5 text-[rgb(var(--text-disabled))]">
            {t('homeV2.trend.rollingAverage')}
          </p>
        </div>
        {legend}
      </div>

      {/* Chart */}
      {chartRegion}

      {/* Footer link */}
      <div className="pt-3 mt-3 border-t border-[rgb(var(--border-primary)/0.35)]">
        <AttendanceTrendFooter />
      </div>
    </div>
  )
}
