/**
 * Export audit, as pure rules: the activity kinds the dialog filters by (each
 * one server `eventType`), the server range for a span of school days, and
 * the CSV. The server bounds rows by UTC time, so the range asks for a day
 * more on each side and the CSV keeps the rows whose school day is inside.
 * Headers and activity names are English, like the other finance CSVs.
 */
import { addIsoDays, formatSchoolDate, isoDateInTimeZone, type SchoolDateOptions } from '@edforge/date-utils'
import { csvCell } from '@edforge/ui/csv'
import type { FinanceAuditEvent, FinanceAuditEventType } from '@edforge/finance-services'

export const AUDIT_KINDS = [
  { id: 'all' },
  { id: 'exportRequested', eventType: 'finance.bulk_export.requested' },
  { id: 'exportLink', eventType: 'finance.bulk_export.url_minted' },
  { id: 'exportReady', eventType: 'finance.bulk_export.succeeded' },
  { id: 'exportFailed', eventType: 'finance.bulk_export.failed' },
  { id: 'billingDone', eventType: 'finance.bulk_generate.succeeded' },
  { id: 'billingFailed', eventType: 'finance.bulk_generate.failed' },
  { id: 'agreementBypassed', eventType: 'finance.agreement.bypassed' },
] as const satisfies readonly { id: string; eventType?: FinanceAuditEventType }[]

export type AuditKind = (typeof AUDIT_KINDS)[number]['id']

const ACTIVITY: Record<FinanceAuditEventType, string> = {
  'finance.bulk_export.requested': 'PDF download requested',
  'finance.bulk_export.started': 'PDF download started',
  'finance.bulk_export.succeeded': 'PDF download ready',
  'finance.bulk_export.failed': 'PDF download failed',
  'finance.bulk_export.url_minted': 'PDF download link issued',
  'finance.opening_balance.set': 'Previous dues set',
  'finance.opening_balance.revised': 'Previous dues changed',
  'finance.bulk_generate.started': 'Bulk billing started',
  'finance.bulk_generate.succeeded': 'Bulk billing finished',
  'finance.bulk_generate.failed': 'Bulk billing failed',
  'finance.agreement.bypassed': 'Billed at standard fees over an agreement',
}

/** The server range for school days `from`..`to`: a day wider on each side. */
export function auditServerRange(from: string, to: string): { from: string; to: string } {
  return { from: addIsoDays(from, -1), to: addIsoDays(to, 1) }
}

export interface AuditCsvOptions {
  from: string
  to: string
  timeZone?: string | null
  names: Record<string, string>
  dates: SchoolDateOptions
}

/** The rows of school days `from`..`to` as CSV, oldest first; undefined when there are none. */
export function auditCsv(events: readonly FinanceAuditEvent[], o: AuditCsvOptions): string | undefined {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: o.timeZone ?? undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const rows = events
    .map((e) => ({ e, at: new Date(e.occurredAt) }))
    .filter(({ at }) => !Number.isNaN(at.getTime()))
    .map((r) => ({ ...r, day: isoDateInTimeZone(o.timeZone, r.at) }))
    .filter(({ day }) => day >= o.from && day <= o.to)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
  if (rows.length === 0) return undefined
  const head = ['Occurred at (UTC)', 'School date', 'School time', 'Activity', 'Event type', 'Done by', 'User id', 'Documents', 'Format', 'Job', 'Student id', 'Invoice id', 'IP address', 'Browser']
  const cells = rows.map(({ e, at, day }) => [
    e.occurredAt,
    formatSchoolDate(day, 'numeric', { ...o.dates, secondary: true }),
    time.format(at),
    ACTIVITY[e.eventType] ?? e.eventType,
    e.eventType,
    o.names[e.operatorId] ?? '',
    e.operatorId,
    e.documentCount,
    e.format,
    e.jobId,
    e.studentId,
    e.invoiceId,
    e.requestIp,
    e.userAgent,
  ])
  return [head, ...cells].map((r) => r.map(csvCell).join(',')).join('\n')
}

export function downloadCsv(csv: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 100)
}
