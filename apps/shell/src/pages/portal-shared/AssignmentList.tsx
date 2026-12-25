/**
 * AssignmentList — Shared assignments section for portal home pages
 *
 * Shows assignments due this week from aggregated classwork.
 */

import { useMemo } from 'react'
import { addIsoDays, schoolDayOf, useSchoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { ContentSection, StatusWord, DashedDivider, Skeleton } from '@edforge/ui'
import type { StatusWordTone } from '@edforge/ui'
import type { ClassworkItem } from '../../hooks/useStudentClasswork'

export interface AssignmentListProps {
  items?: ClassworkItem[]
  loading?: boolean
  staggerIndex?: number
  /** Max items to show before "View all" */
  limit?: number
  /** Link target for "View all" */
  viewAllHref?: string
  /** Humanized empty-state message */
  emptyMessage?: { line1: string; line2?: string }
}

function getAssignmentStatus(
  todayIso: string,
  overdue: string,
  dueDate?: string
): { tone: StatusWordTone; label: string } {
  const dueDay = schoolDayOf(dueDate)
  if (!dueDay) return { tone: 'neutral', label: 'No due date' }

  const diffDays = Math.round(
    (Date.parse(`${dueDay}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / (1000 * 60 * 60 * 24)
  )

  if (diffDays < 0) return { tone: 'danger', label: overdue }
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

export function AssignmentList({
  items,
  loading,
  staggerIndex = 3,
  limit = 5,
  viewAllHref,
  emptyMessage,
}: AssignmentListProps) {
  const { t } = useTranslation('portal')
  const today = useSchoolToday()

  const thisWeekItems = useMemo(() => {
    if (!items) return []
    return items
      .filter((item) => isThisWeek(today, item.dueDate))
      .slice(0, limit)
  }, [items, limit, today])

  if (loading) {
    return (
      <ContentSection staggerIndex={staggerIndex}>
        <Skeleton className="h-5 w-48 mb-3" />
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      </ContentSection>
    )
  }

  return (
    <ContentSection
      heading={t('home.thisWeekAssignments')}
      staggerIndex={staggerIndex}
    >
      {thisWeekItems.length === 0 ? (
        /* Humanized empty state — editorial card with italic serif headline */
        <div
          className="border mt-4"
          style={{
            background: 'rgb(var(--background-secondary))',
            borderColor: 'rgb(var(--border-primary) / 0.35)',
            borderRadius: 22,
            padding: '40px 30px',
            boxShadow: 'var(--elevation-raised)',
            textAlign: 'center',
          }}
        >
          <p
            className="font-display italic"
            style={{
              fontSize: 18,
              fontWeight: 400,
              color: 'rgb(var(--text-secondary))',
              marginBottom: 6,
            }}
          >
            {emptyMessage?.line1 ?? t('home.noAssignmentsThisWeek')}
          </p>
          {emptyMessage?.line2 && (
            <p style={{ fontSize: 13, color: 'rgb(var(--text-tertiary))' }}>
              {emptyMessage.line2}
            </p>
          )}
        </div>
      ) : (
        <div
          className="border mt-4 overflow-hidden"
          style={{
            background: 'rgb(var(--background-secondary))',
            borderColor: 'rgb(var(--border-primary) / 0.35)',
            borderRadius: 22,
            padding: '20px 30px',
            boxShadow: 'var(--elevation-raised)',
          }}
        >
          {thisWeekItems.map((item, i) => {
            const status = getAssignmentStatus(today, t('status.overdue'), item.dueDate)
            return (
              <div key={item.id}>
                {i > 0 && <DashedDivider className="my-0" />}
                <div className="flex items-center gap-3 py-3.5">
                  <div className="flex-1 min-w-0">
                    <p
                      className="font-display truncate"
                      style={{
                        fontSize: 17,
                        fontWeight: 500,
                        letterSpacing: '-0.005em',
                        color: 'rgb(var(--text-primary))',
                      }}
                    >
                      {item.title}
                    </p>
                    {item.courseName && (
                      <p
                        className="font-mono uppercase truncate"
                        style={{
                          fontSize: 10,
                          letterSpacing: '0.08em',
                          color: 'rgb(var(--text-tertiary))',
                          marginTop: 3,
                        }}
                      >
                        {item.courseName}
                      </p>
                    )}
                  </div>
                  <StatusWord tone={status.tone} label={status.label} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {viewAllHref && thisWeekItems.length > 0 && (
        <a
          href={viewAllHref}
          className="inline-block text-xs font-medium mt-2"
          style={{ color: '#1D9E75' }}
        >
          {t('home.viewAll')} →
        </a>
      )}
    </ContentSection>
  )
}
