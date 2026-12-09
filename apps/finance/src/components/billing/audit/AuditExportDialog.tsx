/**
 * Export audit: the school's finance activity log for a span of days as a
 * CSV (bulk PDF downloads, bulk billing runs, invoices billed at standard
 * fees over an agreement), optionally one kind of activity. Read-only. Each
 * payment's and invoice's own changes stay in that record's history.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, DateInput, InlineAlert, Modal, ModalFooter, Select } from '@edforge/ui'
import { addIsoDays } from '@edforge/date-utils'
import { isCode, readApiError } from '@edforge/api-client/errors'
import { useExportFinanceAudit } from '@edforge/finance-services'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { schoolDateOptions } from '../../../utils/format-date'
import { AUDIT_KINDS, auditCsv, auditServerRange, downloadCsv, type AuditKind } from './audit-export'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export function AuditExportDialog({ schoolId, settings, today, onClose }: {
  schoolId: string
  settings: ResolvedSettings
  today: string
  onClose: () => void
}) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.audit.${key}`, vals(o))
  const exporter = useExportFinanceAudit()
  const [from, setFrom] = useState(() => addIsoDays(today, -29))
  const [to, setTo] = useState(today)
  const [kind, setKind] = useState<AuditKind>('all')
  const [problem, setProblem] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)
  const invalid = !from || !to ? k('rangeRequired') : from > to ? k('rangeOrder') : to > today ? k('rangeFuture') : null

  const run = async () => {
    setProblem(null)
    if (invalid) return
    const picked = AUDIT_KINDS.find((c) => c.id === kind)
    try {
      const { events, names } = await exporter.mutateAsync({
        ...auditServerRange(from, to),
        schoolId,
        eventType: picked && 'eventType' in picked ? picked.eventType : undefined,
      })
      const csv = auditCsv(events, { from, to, timeZone: settings.timezone, names, dates: schoolDateOptions(settings, 'en') })
      if (!csv) return setProblem({ tone: 'info', text: k('none') })
      downloadCsv(csv, `finance-audit-${from}-to-${to}.csv`)
      toast.success(k('done'))
      onClose()
    } catch (err) {
      const { status } = readApiError(err)
      setProblem({
        tone: 'danger',
        text: isCode(err, 'FINANCE_STAFF_REQUIRED') ? k('staffOnly') : status === 403 ? k('forbidden') : status === 404 ? k('noSchool') : k('failed'),
      })
    }
  }

  return (
    <Modal presentation="auto" open onClose={() => !exporter.isPending && onClose()} title={k('title')} description={k('description')} showCloseButton={!exporter.isPending}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput id="audit-from" label={k('from')} value={from} onChange={setFrom} calendarSystem={settings.calendarSystem} today={today} max={today} />
          <DateInput id="audit-to" label={k('to')} value={to} onChange={setTo} calendarSystem={settings.calendarSystem} today={today} max={today} error={invalid ?? undefined} />
        </div>
        <Select
          label={k('kind')}
          optionalText={null}
          value={kind}
          onChange={(value) => setKind((value as AuditKind | null) ?? 'all')}
          options={AUDIT_KINDS.map((c) => ({ value: c.id, label: k(`kinds.${c.id}`) }))}
        />
        <p className="text-sm text-[rgb(var(--text-secondary))]">{k('holds')}</p>
        {problem && <InlineAlert variant={problem.tone}>{problem.text}</InlineAlert>}
      </div>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={exporter.isPending}>{k('cancel')}</Button>
        <Button onClick={() => void run()} disabled={exporter.isPending || !!invalid}>
          {exporter.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
          {exporter.isPending ? k('working') : k('download')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
