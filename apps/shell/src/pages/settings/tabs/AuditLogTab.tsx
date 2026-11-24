/**
 * School detail → Audit log: every configuration change to the school,
 * newest first, as readable lines (what changed, who, field: before → after),
 * with an action filter and a CSV export of what is shown.
 * `GET /schools/:schoolId/audit-log` answers a tenant admin only and returns
 * the latest entries without a cursor.
 */

import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import { schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { useUserDisplayNames } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import { ActivityTimeline, Button, InlineAlert, PillSelect } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { auditWhen, schoolAuditItems, type AuditItemContext } from '@/components/settings/audit/audit-items'
import { fieldLabel, formatAuditValue, fromChangeList } from '@/lib/audit-changes'
import { useShell } from '@/lib/shell-context'
import type { Translate } from '@/lib/users-access'
import { tenantService } from '@/services/tenant.service'

const ACTIONS = ['create', 'update', 'delete', 'status_change', 'version_change', 'exam_dates_updated'] as const

interface AuditLogTabProps {
  schoolId: string
}

export default function AuditLogTab({ schoolId }: AuditLogTabProps) {
  const { t: translate, i18n } = useTranslation('settings')
  const t: Translate = useCallback((key, values) => translate(key, values), [translate])
  const language = i18n.language ?? 'en'
  const timeZone = useSchoolSettings()?.timezone
  const { availableSchools } = useShell()
  const [action, setAction] = useState('')

  const log = useQuery({
    queryKey: ['auditLog', schoolId, action],
    queryFn: () => tenantService.getAuditLog(schoolId, action ? { action } : {}),
    enabled: !!schoolId,
    staleTime: 2 * 60 * 1000,
  })
  const entries = useMemo(() => log.data?.items ?? [], [log.data])
  const names = useUserDisplayNames(entries.filter((e) => !e.changedByName).map((e) => e.changedBy))
  const ctx: AuditItemContext = useMemo(() => {
    const schools = new Map(availableSchools.map((s) => [s.id, s.name]))
    return { t, language, timeZone, schoolName: (id: string) => schools.get(id), nameOf: (userId: string) => names[userId] }
  }, [t, language, timeZone, availableSchools, names])
  const items = useMemo(() => schoolAuditItems(entries, ctx), [entries, ctx])

  const exportCsv = () => {
    const head = (['when', 'change', 'by', 'details'] as const).map((k) => t(`audit.csv.${k}`))
    const body = entries.map((e, i) => [
      auditWhen(e.changedAt, ctx),
      String(items[i].title),
      e.changedByName || names[e.changedBy] || '',
      fromChangeList(e.changes)
        .map((c) => `${fieldLabel(c.field, t)}: ${formatAuditValue(c.field, c.before, ctx)} → ${formatAuditValue(c.field, c.after, ctx)}`)
        .join('; '),
    ])
    const csv = [head, ...body].map((row) => row.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `school-audit-log-${schoolToday(timeZone)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const refused = readApiError(log.error).status === 403

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('audit.school.title')}</h2>
          <p className="mt-0.5 text-xs text-[rgb(var(--text-tertiary))]">{t('audit.school.description')}</p>
        </div>
        <div className="flex items-center gap-2">
          <PillSelect
            label={t('audit.school.actionFilter')}
            value={action}
            active={!!action}
            hue="teal"
            options={[{ value: '', label: t('audit.school.allActions') }, ...ACTIONS.map((a) => ({ value: a, label: t(`audit.school.actionName.${a}`) }))]}
            onChange={setAction}
          />
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={entries.length === 0}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {t('audit.school.export')}
          </Button>
        </div>
      </div>

      {log.isPending ? (
        <div className="h-48 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
      ) : log.isError ? (
        refused ? (
          <InlineAlert variant="warning">{t('audit.school.forbidden')}</InlineAlert>
        ) : (
          <InlineAlert variant="danger">
            <span className="flex flex-wrap items-center justify-between gap-3">
              {t('audit.loadFailed')}
              <Button variant="outline" size="sm" onClick={() => void log.refetch()}>{t('usersAccess.error.retry')}</Button>
            </span>
          </InlineAlert>
        )
      ) : (
        <section aria-label={t('audit.school.title')} className="rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-primary))] px-4 py-3">
          <ActivityTimeline
            label={t('audit.school.title')}
            items={items}
            empty={action ? t('audit.emptyFiltered') : t('audit.school.empty')}
            showOlderLabel={t('audit.showOlder')}
            notice={log.data?.hasMore ? <p className="text-xs text-[rgb(var(--text-secondary))]">{t('audit.school.latestOnly', { count: entries.length })}</p> : undefined}
          />
        </section>
      )}
    </div>
  )
}
