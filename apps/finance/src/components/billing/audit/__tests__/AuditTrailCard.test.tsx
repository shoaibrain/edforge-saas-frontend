/**
 * FIN-4.9: the audit trail card on the invoice and receipt pages.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import type * as FinanceServicesModule from '@edforge/finance-services'
import { AuditTrailCard } from '../AuditTrailCard'
import { auditActionKey, auditStatusChange } from '../audit-labels'

type FinanceServices = typeof FinanceServicesModule

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, v?: Record<string, unknown>) =>
      v && 'defaultValue' in v ? String(v.defaultValue) : v ? `${k}:${JSON.stringify(v)}` : k,
  }),
}))

const auditState: { current: Record<string, unknown> } = { current: {} }
const loadMore = vi.fn()
const refetch = vi.fn()

vi.mock('@edforge/archetype', () => ({ UuidBadge: ({ value }: { value: string }) => <code>{value}</code> }))
const names = { actorsLoading: false, studentsLoading: false }

vi.mock('@edforge/finance-services', async () => {
  const actual = await vi.importActual<FinanceServices>('@edforge/finance-services')
  return {
    auditShares: actual.auditShares,
    useLedgerAudit: () => auditState.current,
    useUserDisplayNamesState: (ids: string[]) => ({
      names: Object.fromEntries(ids.map((id) => [id, id === 'u-known' && !names.actorsLoading ? 'Sita Sharma' : undefined])),
      loading: names.actorsLoading,
    }),
    useStudentNames: (_school: string, ids: Array<string | undefined>, known: Record<string, string> = {}) => ({
      names: { ...known, ...Object.fromEntries(ids.filter(Boolean).map((id) => [id, id === 'stu-a' && !names.studentsLoading ? 'Asha Thakur' : known[id!]])) },
      loading: names.studentsLoading,
    }),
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
  loadMoreFailed: false,
  refetch,
}

function renderCard() {
  return render(
    <AuditTrailCard schoolId="s-1" entityType="PAYMENT" entityId="p-1" settings={settings} format={(n) => `Rs ${n}`} />,
  )
}

beforeEach(() => {
  auditState.current = { ...base }
  names.actorsLoading = false
  names.studentsLoading = false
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
            { studentId: 'stu-a', amount: 100, invoiceIds: ['i1'] },
            { studentId: 'bbbbbbbb-2222', amount: 200, invoiceIds: ['i2'] },
          ] } },
      ],
    }
    renderCard()
    expect(screen.getAllByTestId('audit-row')).toHaveLength(1)
    const shares = screen.getAllByTestId('audit-share')
    expect(shares).toHaveLength(2)
    expect(shares[0].textContent).toContain('Asha Thakur')
    expect(shares[1].textContent).toContain('bbbbbbbb-2222')
  })

  it('names the student on each row of a payment, so per-student rows are told apart', () => {
    auditState.current = {
      ...base,
      items: ['stu-a', 'stu-b'].map((studentId, i) => ({
        id: `a${i}`, action: 'payment.recorded', subjectType: 'PAYMENT', subjectId: 'p-1', schoolId: 's-1',
        studentId, actorId: 'u-known', amount: 100, occurredAt: '2026-06-01T10:00:00Z',
      })),
    }
    render(
      <AuditTrailCard schoolId="s-1" entityType="PAYMENT" entityId="p-1" settings={settings} format={(n) => `Rs ${n}`}
        knownStudents={{ 'stu-b': 'Bikash Thakur' }} />,
    )
    const students = screen.getAllByTestId('audit-student').map((n) => n.textContent)
    expect(students).toEqual(['auditTrail.student Asha Thakur', 'auditTrail.student Bikash Thakur'])
  })

  it('shows a status change from before/after, and roles through i18n', () => {
    auditState.current = {
      ...base,
      items: [{ id: 'a1', action: 'invoice.cancelled', subjectType: 'INVOICE', subjectId: 'p-1', schoolId: 's-1',
        actorId: 'u-known', actorRole: 'TenantAdmin', occurredAt: '2026-06-01T10:00:00Z',
        before: { status: 'issued' }, after: { status: 'cancelled' } }],
    }
    renderCard()
    expect(screen.getByText(/auditTrail.statusChange/).textContent).toContain('"from":"issued","to":"cancelled"')
    expect(screen.getByText(/auditTrail.byWithRole/).textContent).toContain('Tenant Admin')
    expect(auditStatusChange({ before: { status: 'paid' }, after: { status: 'paid' } })).toBeNull()
  })

  it('shows a skeleton, not "a staff member", while the names load', () => {
    names.actorsLoading = true
    auditState.current = {
      ...base,
      items: [{ id: 'a1', action: 'payment.recorded', subjectType: 'PAYMENT', subjectId: 'p-1', schoolId: 's-1',
        actorId: 'u-known', occurredAt: '2026-06-01T10:00:00Z' }],
    }
    renderCard()
    expect(screen.queryByText(/auditTrail.unknownUser/)).toBeNull()
    expect(screen.queryByText(/auditTrail.by/)).toBeNull()
  })

  it('a failed Load more keeps the rows, says so, and retries the next page', () => {
    auditState.current = {
      ...base,
      hasMore: true,
      loadMoreFailed: true,
      error: { response: { status: 503 } },
      errorStatus: 503,
      items: [{ id: 'a1', action: 'invoice.issued', subjectType: 'INVOICE', subjectId: 'p-1', schoolId: 's-1',
        actorId: 'u-known', occurredAt: '2026-06-01T10:00:00Z' }],
    }
    renderCard()
    expect(screen.getAllByTestId('audit-row')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toBe('auditTrail.loadError')
    fireEvent.click(screen.getByRole('button', { name: 'auditTrail.retry' }))
    expect(loadMore).toHaveBeenCalled()
    expect(refetch).not.toHaveBeenCalled()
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
