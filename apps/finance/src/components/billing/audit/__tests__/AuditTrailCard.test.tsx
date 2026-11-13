/**
 * FIN-4.9: the audit trail card on the invoice and receipt pages.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import type * as FinanceServicesModule from '@edforge/finance-services'
import { AuditTrailCard, auditActionKey } from '../AuditTrailCard'

type FinanceServices = typeof FinanceServicesModule

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, v?: Record<string, unknown>) => (v ? `${k}:${JSON.stringify(v)}` : k),
  }),
}))

const auditState: { current: Record<string, unknown> } = { current: {} }
const loadMore = vi.fn()
const refetch = vi.fn()

vi.mock('@edforge/archetype', () => ({ UuidBadge: () => null }))

vi.mock('@edforge/finance-services', async () => {
  const actual = await vi.importActual<FinanceServices>('@edforge/finance-services')
  return {
    auditShares: actual.auditShares,
    useLedgerAudit: () => auditState.current,
    useUserDisplayNames: (ids: string[]) =>
      Object.fromEntries(ids.map((id) => [id, id === 'u-known' ? 'Sita Sharma' : undefined])),
  }
})

const settings = {
  currency: 'NPR',
  timezone: 'Asia/Kathmandu',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '24h',
  calendarSystem: 'gregorian',
  enableDualDateDisplay: false,
  numberFormat: 'international',
  locale: 'en-US',
  weekStartsOn: 'sunday',
} as unknown as ResolvedSettings

const base = {
  items: [],
  isLoading: false,
  isFetchingNextPage: false,
  hasMore: false,
  loadMore,
  error: null,
  errorStatus: undefined,
  refetch,
}

function renderCard() {
  return render(
    <AuditTrailCard schoolId="s-1" entityType="PAYMENT" entityId="p-1" settings={settings} format={(n) => `Rs ${n}`} />,
  )
}

beforeEach(() => {
  auditState.current = { ...base }
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('AuditTrailCard (FIN-4.9)', () => {
  it('maps an action to its i18n key', () => {
    expect(auditActionKey('payment.voided')).toBe('auditTrail.actions.payment_voided')
  })

  it('shows each row with the actor name and school role, not the raw user id', () => {
    auditState.current = {
      ...base,
      items: [
        {
          id: 'a1',
          action: 'payment.recorded',
          subjectType: 'PAYMENT',
          subjectId: 'p-1',
          schoolId: 's-1',
          actorId: 'u-known',
          actorRole: 'TenantUser',
          actorSchoolRole: 'Accountant',
          amount: 1500,
          occurredAt: '2026-06-01T10:00:00Z',
        },
      ],
    }
    renderCard()
    expect(screen.getAllByTestId('audit-row')).toHaveLength(1)
    expect(screen.getByText(/auditTrail.byWithRole/).textContent).toContain('Sita Sharma')
    expect(screen.getByText(/auditTrail.byWithRole/).textContent).toContain('Accountant')
    expect(screen.queryByText(/u-known/)).toBeNull()
    expect(screen.getByText('01/06/2026, 15:45')).toBeTruthy()
  })

  it('falls back to a neutral label when the name cannot be resolved', () => {
    auditState.current = {
      ...base,
      items: [
        { id: 'a1', action: 'payment.voided', subjectType: 'PAYMENT', subjectId: 'p-1', schoolId: 's-1',
          actorId: 'u-missing', reason: 'Cheque bounced', occurredAt: '2026-06-01T10:00:00Z' },
      ],
    }
    renderCard()
    expect(screen.getByText(/auditTrail.by:/).textContent).toContain('auditTrail.unknownUser')
    expect(screen.getByText(/Cheque bounced/)).toBeTruthy()
  })

  it('lists per-student shares for a multi-student reversal on one row', () => {
    auditState.current = {
      ...base,
      items: [
        { id: 'a1', action: 'payment.refunded', subjectType: 'PAYMENT', subjectId: 'p-1', schoolId: 's-1',
          actorId: 'u-known', amount: 300, occurredAt: '2026-06-01T10:00:00Z',
          after: { shares: [
            { studentId: 'aaaaaaaa-1111', amount: 100, invoiceIds: ['i1'] },
            { studentId: 'bbbbbbbb-2222', amount: 200, invoiceIds: ['i2'] },
          ] } },
      ],
    }
    renderCard()
    expect(screen.getAllByTestId('audit-row')).toHaveLength(1)
    expect(screen.getAllByTestId('audit-share')).toHaveLength(2)
  })

  it('hides the card for a 403 (not finance staff)', () => {
    auditState.current = { ...base, error: new Error('forbidden'), errorStatus: 403 }
    const { container } = renderCard()
    expect(container.innerHTML).toBe('')
  })

  it('explains an invalid cursor and offers a retry', () => {
    auditState.current = {
      ...base,
      error: { response: { status: 400, data: { code: 'INVALID_CURSOR' } } },
      errorStatus: 400,
    }
    renderCard()
    expect(screen.getByRole('alert').textContent).toBe('auditTrail.invalidCursor')
    fireEvent.click(screen.getByRole('button', { name: 'auditTrail.retry' }))
    expect(refetch).toHaveBeenCalled()
  })

  it('shows the empty state and pages with Load more', () => {
    renderCard()
    expect(screen.getByText('auditTrail.empty')).toBeTruthy()
    cleanup()
    auditState.current = {
      ...base,
      hasMore: true,
      items: [{ id: 'a1', action: 'invoice.issued', subjectType: 'INVOICE', subjectId: 'p-1', schoolId: 's-1',
        actorId: 'u-known', occurredAt: '2026-06-01T10:00:00Z' }],
    }
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: 'auditTrail.loadMore' }))
    expect(loadMore).toHaveBeenCalled()
  })
})
