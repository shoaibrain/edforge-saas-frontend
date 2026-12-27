/**
 * The safety alerts above the roll (drawing state `alert`): one line per
 * student on the seats who has one. Until the read answers, and when it
 * fails, the page says so: silence here would read as "no allergies".
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { HeartPulse } from 'lucide-react'
import { useAcademicsI18n } from '../../../lib/i18n'
import { listHealthAlerts } from '../../../services/health-alert.service'

export function useHealthAlerts(schoolId: string) {
  const query = useQuery({
    queryKey: ['attendance', 'health-alerts', schoolId],
    queryFn: () => listHealthAlerts(schoolId),
    enabled: !!schoolId,
    retry: false,
    staleTime: 60_000,
  })
  const state = query.data ? 'ready' : query.isError || query.fetchStatus === 'paused' ? 'failed' : 'loading'
  const byStudent = useMemo(() => new Map((query.data ?? []).map((item) => [item.studentId, item.alert])), [query.data])
  return { state, byStudent, retry: () => void query.refetch() } as const
}

export function HealthAlertLine({ state, lines, onRetry }: { state: 'ready' | 'failed' | 'loading'; lines: readonly { id: string; name: string; alert: string }[]; onRetry: () => void }) {
  const { t } = useAcademicsI18n()
  if (state === 'loading') return <span role="status">{t('takeAttendance.alerts.loading')}</span>
  // The kit sets each note inside a paragraph, so everything here is phrasing content.
  return (
    <span
      role="note"
      className="-mx-1 flex items-center gap-2.5 px-3.5 py-2.5 text-sm leading-5 text-[rgb(var(--text-primary))]"
    >
      <HeartPulse aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
      <span className="min-w-0 flex-1">
        {state === 'failed' ? (
          <>
            {t('takeAttendance.alerts.failed')}{' '}
            <button type="button" onClick={onRetry} className="rounded-[var(--radius-md)] font-semibold text-[rgb(var(--tint))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))]">
              {t('common:states.tryAgain')}
            </button>
          </>
        ) : (
          lines.map((line) => (
            <span key={line.id} className="block [&+span]:mt-1.5">
              <b>{line.name}</b> · {line.alert}
            </span>
          ))
        )}
      </span>
    </span>
  )
}
