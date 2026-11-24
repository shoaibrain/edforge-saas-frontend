/**
 * Export audit's rules (#630): the server range is a day wider each side, the
 * CSV keeps the rows of the picked school days, oldest first, and a cell a
 * spreadsheet would run as a formula is neutralised.
 */
import { describe, it, expect } from 'vitest'
import type { FinanceAuditEvent } from '@edforge/finance-services'
import { auditCsv, auditServerRange } from '../audit-export'

const event = (eventId: string, occurredAt: string, o: Partial<FinanceAuditEvent> = {}): FinanceAuditEvent => ({
  eventId,
  eventType: 'finance.bulk_export.url_minted',
  occurredAt,
  operatorId: 'u-1',
  schoolId: 's-1',
  ...o,
})
const options = { from: '2026-11-01', to: '2026-11-24', timeZone: 'Asia/Kathmandu', names: { 'u-1': 'Kamala' }, dates: { calendar: 'gregorian', timeZone: 'Asia/Kathmandu' } }

describe('auditServerRange', () => {
  it('asks for a day more on each side', () => {
    expect(auditServerRange('2026-11-01', '2026-11-24')).toEqual({ from: '2026-10-31', to: '2026-11-25' })
  })
})

describe('auditCsv', () => {
  it('keeps the rows whose school day is in the range, oldest first', () => {
    const csv = auditCsv(
      [
        event('late', '2026-11-24T18:30:00.000Z'),
        event('in-last', '2026-11-24T10:00:00.000Z'),
        event('before', '2026-10-31T17:00:00.000Z'),
        event('in-first', '2026-10-31T19:00:00.000Z', { eventType: 'finance.agreement.bypassed', studentId: 'st-1', invoiceId: 'inv-1' }),
      ],
      options,
    )!
    const lines = csv.split('\n')
    expect(lines[0]).toBe('Occurred at (UTC),School date,School time,Activity,Event type,Done by,User id,Documents,Format,Job,Student id,Invoice id,IP address,Browser')
    expect(lines.slice(1).map((l) => l.split(',')[0])).toEqual(['2026-10-31T19:00:00.000Z', '2026-11-24T10:00:00.000Z'])
    expect(lines[1]).toBe('2026-10-31T19:00:00.000Z,2026-11-01,00:45,Billed at standard fees over an agreement,finance.agreement.bypassed,Kamala,u-1,,,,st-1,inv-1,,')
  })

  it('neutralises formula cells and quotes commas', () => {
    const csv = auditCsv(
      [event('e', '2026-11-10T06:00:00.000Z', { operatorId: 'u-2', userAgent: '=HYPERLINK("http://x")', format: 'zip', documentCount: 12 })],
      { ...options, names: { 'u-2': '+SUM(A1), Admin' } },
    )!
    const row = csv.split('\n')[1]!
    expect(row).toContain(`"'+SUM(A1), Admin"`)
    expect(row).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(row).toContain(',12,zip,')
  })

  it('is undefined when no row falls in the range', () => {
    expect(auditCsv([event('e', '2026-12-01T06:00:00.000Z')], options)).toBeUndefined()
  })
})
