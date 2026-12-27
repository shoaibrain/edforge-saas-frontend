/**
 * AssignmentList — Shared assignments section for portal home pages
 *
 * Shows assignments due this week from aggregated classwork.
 */

import { useMemo } from 'react'
import { addIsoDays, schoolDayOf, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { OverviewSection, Skeleton, StatusWord } from '@edforge/ui'
import type { StatusWordTone } from '@edforge/ui'
import type { ClassworkItem } from '../../hooks/useStudentClasswork'

export interface AssignmentListProps {
  items?: ClassworkItem[]
  loading?: boolean
}

function getAssignmentStatus(todayIso: string, dueDate?: string): { tone: StatusWordTone; label: string } {
  const dueDay = schoolDayOf(dueDate)
  if (!dueDay) return { tone: 'neutral', label: 'No due date' }

  const diffDays = Math.round(
    (Date.parse(`${dueDay}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / (1000 * 60 * 60 * 24)
  )

  if (diffDays < 0) return { tone: 'danger', label: 'Overdue' }
  if (diffDays === 0) return { tone: 'warning', label: 'Due today' }
  if (diffDays === 1) return { tone: 'warning', label: 'Due tomorrow' }
  return { tone: 'neutral', label: `Due in ${diffDays}d` }
}

function isThisWeek(todayIso: string, dateStr?: string): boolean {
  const dueDay = schoolDayOf(dateStr)
  if (!dueDay) return false
  const dow = new Date(`${todayIso}T00:00:00Z`).getUTCDay()
  const startOfWeekIso = addIsoDays(todayIso, -dow)
  const endOfWeekIso = addIsoDays(startOfWeekIso, 7)
  return dueDay >= startOfWeekIso && dueDay < endOfWeekIso
}

export function AssignmentList({ items, loading }: AssignmentListProps) {
  const { t } = useTranslation('portal')
  const today = useSchoolToday()

  const thisWeekItems = useMemo(
    () => (items ?? []).filter((item) => isThisWeek(today, item.dueDate)).slice(0, 5),
    [items, today],
  )

  const rows = thisWeekItems.map((item) => {
    const status = getAssignmentStatus(today, item.dueDate)
    return {
      key: item.id,
      title: item.title,
      sub: item.courseName,
      value: <StatusWord tone={status.tone} label={status.label} />,
    }
  })

  return (
    <div className="animate-fade-in stagger-3">
      <OverviewSection
        title={t('home.thisWeekAssignments')}
        rows={loading ? [] : rows}
        summary={!loading && rows.length === 0 ? t('home.noAssignmentsThisWeek') : undefined}
      >
        {loading && <Skeleton className="h-40" />}
      </OverviewSection>
    </div>
  )
}
