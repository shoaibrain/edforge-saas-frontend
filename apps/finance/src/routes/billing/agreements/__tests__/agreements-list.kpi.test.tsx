/**
 * The agreements list: In force and Drafts waiting take the server summary
 * when present (FIN-AG.14), else count the loaded rows; Agreed in force and
 * Still owed add up the loaded rows (a cancelled agreement's debt is still
 * owed). Rows name the students and show what each agreement collected.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'

const fixed = (total: number, ids: string[]) => ({
  agreementType: 'fixed_total', totalAmount: total, allocation: ids.map((studentId) => ({ studentId, amount: total / ids.length })),
})

const h = vi.hoisted(() => ({
  summary: undefined as undefined | { activeCount: number; draftCount: number; studentsCovered: number },
  items: [] as Array<Record<string, unknown>>,
}))

const ITEMS = [
  {
    id: 'a1', title: 'Chaudhary siblings', status: 'active', agreementType: 'fixed_total', studentIds: ['s1', 's2'], coveredFeeTypes: ['tuition'],
    payer: { name: 'Santosh Chaudhary' }, effectiveFrom: '2026-09-01', effectiveTo: '2027-06-30', terms: fixed(20000, ['s1', 's2']),
    studentNames: [{ studentId: 's1', name: 'Aadesh Chaudhary' }, { studentId: 's2', name: 'Aashik Chaudhary' }],
    figures: { billed: 20000, collected: 17000, outstanding: 3000, lateInvoiceCount: 1 },
  },
  {
    id: 'a2', title: 'Ansari family', status: 'cancelled', agreementType: 'fixed_total', studentIds: ['s3', 's4'], coveredFeeTypes: ['tuition'],
    payer: { name: 'Salim Ansari' }, effectiveFrom: '2026-07-01', effectiveTo: '2027-06-30', terms: fixed(30000, ['s3', 's4']),
    studentNames: [{ studentId: 's3', name: 'Aahil Ansari' }, { studentId: 's4' }],
    figures: { billed: 30000, collected: 19056.6, outstanding: 10943.4, lateInvoiceCount: 1 },
  },
  {
    id: 'a3', title: 'WAVE smoke', status: 'draft', agreementType: 'fixed_total', studentIds: ['s6'], coveredFeeTypes: ['tuition'],
    payer: { name: 'QA' }, effectiveFrom: '2026-11-08', effectiveTo: '2027-04-14', terms: fixed(1000, ['s6']),
    studentNames: [{ studentId: 's6', name: 'Zz Two' }],
  },
]

vi.mock('@edforge/finance-services', () => ({
  useAgreements: () => ({
    items: h.items, isLoading: false, hasMore: false, error: null, partial: false,
    loadMore: vi.fn(), isFetchingNextPage: false, totalLoaded: h.items.length, summary: h.summary,
  }),
  buildServerPaginationProps: () => ({ serverPagination: undefined, isFetching: false }),
}))
vi.mock('@edforge/ui', () => ({
  // Render each column's cell, so the row content is under test.
  TanstackDataTable: ({ columns, data }: { columns: Array<{ id?: string; accessorKey?: string; cell: (c: { row: { original: unknown } }) => React.ReactNode }>; data: unknown[] }) => (
    <table>
      <tbody>
        {data.map((row, i) => (
          <tr key={i} data-testid={`row-${i}`}>
            {columns.map((c) => <td key={c.id ?? c.accessorKey}>{c.cell({ row: { original: row } })}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  ),
  PageHeader: () => null,
  StatusBadge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  Avatar: ({ name }: { name: string }) => <span>{`avatar:${name}`}</span>,
  cn: (...c: unknown[]) => c.filter(Boolean).join(' '),
  useServerSearch: () => ({ search: '', tableProps: {} }),
  StatBand: ({ metrics }: { metrics: Array<{ label: string; value: string; sub?: string }> }) => (
    <dl>{metrics.map((m) => <div key={m.label} data-testid={m.label}><dd>{m.value}</dd>{m.sub && <dt>{m.sub}</dt>}</div>)}</dl>
  ),
}))
vi.mock('@edforge/ui/avatar', () => ({ avatarUrl: () => undefined }))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `NPR ${n}` }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-16' }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({ dateFormat: 'DD/MM/YYYY', locale: 'en-US', timezone: 'Asia/Kathmandu' }) }))
vi.mock('../../../../lib/server-table-labels', () => ({ useServerTableLabels: () => ({}) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'amount' in o ? `${k}:${o.amount}` : k) }),
}))

import AgreementsListPage from '../index'

afterEach(() => {
  cleanup()
  h.summary = undefined
  h.items = []
})

const kpi = (label: string) => within(screen.getByTestId(label)).getByRole('definition').textContent

describe('Agreements list KPIs', () => {
  it('without a server summary, counts the loaded rows', () => {
    h.items = ITEMS
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.inForce')).toBe('1')
    expect(kpi('agreement.stats.draftsWaiting')).toBe('1')
  })

  it('uses the server summary when present', () => {
    h.items = ITEMS
    h.summary = { activeCount: 7, draftCount: 4, studentsCovered: 31 }
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.inForce')).toBe('7')
    expect(kpi('agreement.stats.draftsWaiting')).toBe('4')
  })

  it('adds agreed on agreements in force, and still owed on every agreement including a cancelled one', () => {
    h.items = ITEMS
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.agreedInForce')).toBe('NPR 20000')
    expect(kpi('agreement.stats.stillOwed')).toBe('NPR 13943.4')
  })

  it('shows no still-owed figure against a server that sends no row figures', () => {
    h.items = ITEMS.map(({ studentNames: _s, figures: _f, ...rest }) => rest)
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.stillOwed')).toBe('—')
  })
})

describe('Agreements list rows', () => {
  it('names the students and shows what each agreement collected, with the late amount', () => {
    h.items = ITEMS
    render(<AgreementsListPage />)
    const active = screen.getByTestId('row-0')
    expect(within(active).getByText('Aadesh, Aashik')).toBeInTheDocument()
    expect(within(active).getByText(/17000 · 85%/)).toBeInTheDocument()
    expect(within(active).getByText('agreement.list.late:NPR 3000')).toBeInTheDocument()
    expect(within(active).getByText(/Santosh Chaudhary/)).toBeInTheDocument()
  })

  it('a draft says it was never billed; a student nobody can name is not invented', () => {
    h.items = ITEMS
    render(<AgreementsListPage />)
    expect(within(screen.getByTestId('row-2')).getByText('agreement.list.neverBilled')).toBeInTheDocument()
    expect(within(screen.getByTestId('row-1')).getByText(/^Aahil/)).toBeInTheDocument()
  })
})
