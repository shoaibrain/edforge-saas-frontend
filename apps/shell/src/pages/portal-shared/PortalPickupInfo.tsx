/**
 * PortalPickupInfo — School day start, lunch (when scheduled), and dismissal summary
 * derived strictly from the active bell schedule.
 */

import { useMemo } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Sun, Coffee, Moon } from 'lucide-react'
import type { BellSchedule } from '../../hooks/usePortalBellSchedule'

export interface PortalPickupInfoProps {
  bellSchedules?: BellSchedule[]
}

export function PortalPickupInfo({ bellSchedules }: PortalPickupInfoProps) {
  const { t } = useTranslation('portal')
  const cards = useMemo(() => {
    if (!bellSchedules || bellSchedules.length === 0) return []

    const schedule = bellSchedules.find((bs) => bs.isDefault && bs.isActive)
      ?? bellSchedules.find((bs) => bs.isActive)
      ?? bellSchedules[0]

    if (!schedule || schedule.classPeriods.length === 0) return []

    const sorted = [...schedule.classPeriods].sort((a, b) => a.periodNumber - b.periodNumber)

    const dropOff = schedule.startTime ?? sorted[0].startTime
    const pickup = schedule.endTime ?? sorted[sorted.length - 1].endTime
    const lunchPeriod = sorted.find((p) => p.periodType === 'lunch')

    const result = [
      {
        key: 'dropoff',
        label: 'School start',
        time: dropOff,
        icon: Sun,
        color: 'var(--fp-butter)',
        bg: 'var(--fp-butter-soft)',
        desc: schedule.bellScheduleName || 'First bell',
      },
    ]

    if (lunchPeriod) {
      result.push({
        key: 'lunch',
        label: lunchPeriod.classPeriodName || t('schedule.lunch'),
        time: lunchPeriod.startTime,
        icon: Coffee,
        color: 'var(--fp-sage)',
        bg: 'var(--fp-sage-soft)',
        desc: `${formatTime(lunchPeriod.startTime)} – ${formatTime(lunchPeriod.endTime)}`,
      })
    }

    result.push({
      key: 'pickup',
      label: 'Dismissal',
      time: pickup,
      icon: Moon,
      color: 'var(--fp-indigo)',
      bg: 'var(--fp-indigo-soft)',
      desc: 'End of school day',
    })

    return result
  }, [bellSchedules, t])

  if (cards.length === 0) return null

  return (
    <div className="fp-pickup-strip">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <div key={card.key} className="fp-pickup-card">
            <div className="fp-pickup-icon" style={{ background: card.bg, color: card.color }}>
              <Icon size={20} strokeWidth={2} />
            </div>
            <div>
              <h4>{card.label}</h4>
              <strong>{formatTime(card.time)}</strong>
              <span>{card.desc}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function formatTime(t: string): string {
  const parts = t.split(':').map(Number)
  const h = parts[0] ?? 0
  const m = parts[1] ?? 0
  const ampm = h >= 12 ? 'pm' : 'am'
  const hr = h % 12 || 12
  return `${hr}:${m.toString().padStart(2, '0')} ${ampm}`
}
