/**
 * Accounts on a phone, the counter's front door (#717 spec §5.2): the server
 * searches; with no search, the students who owe; owing is not red.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  filters: [] as unknown[],
  items: [] as unknown[],
}))

vi.mock('@edforge/finance-services', () => ({
  useStudentAccountsInfinite: (_s: string, filters: unknown) => (h.filters.push(filters), { items: h.items, isLoading: false, error: null, hasMore: false, isFetchingNextPage: false, loadMore: vi.fn(), refetch: vi.fn() }),
  useStudentAccountSummary: () => ({ data: { totalAccounts: 140, accountsWithBalance: 132, accountsFullyPaid: 8, totalOutstanding: 425000, totalPaid: 0, truncated: false } }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import { PhoneAccounts } from '../PhoneAccounts'

const realMatchMedia = window.matchMedia
beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
})
afterAll(() => {
  window.matchMedia = realMatchMedia
})

const account = (id: string, name: string, balance: number, gradeLevel?: string) => ({ id, studentId: `stu-${id}`, schoolId: 's-1', studentName: name, balance, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '', gradeLevel })

beforeEach(() => {
  h.navigate.mockReset()
  h.filters = []
  h.items = [account('1', 'Asha Thakur', 12500, '5'), account('2', 'Bikash Rai', 0, '2'), account('3', 'Chandra Lama', -500)]
})

describe('PhoneAccounts', () => {
  it('opens on the students who owe, with the school total, and no table', () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    expect(h.filters.at(-1)).toEqual({ hasOutstandingBalance: true })
    expect(screen.getByText('NPR 4,25,000 owed by 132 students')).toBeTruthy()
    expect(screen.getByText('NPR 12,500')).toBeTruthy()
    expect(screen.getByText('Paid up')).toBeTruthy()
    expect(screen.getByText('In credit NPR 500')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  it('searches the server from two letters', async () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'as' } })
    await waitFor(() => expect(h.filters.at(-1)).toEqual({ search: 'as' }))
  })

  it('a row opens the student’s account', () => {
    render(<PhoneAccounts schoolId="s-1" search={{}} />)
    fireEvent.click(screen.getByRole('link', { name: /Asha Thakur/ }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts/$studentId', params: { studentId: 'stu-1' }, search: {} })
  })

  it('a link to everyone shows every account', () => {
    render(<PhoneAccounts schoolId="s-1" search={{ chip: 'all' }} />)
    expect(h.filters.at(-1)).toEqual({})
  })
})
