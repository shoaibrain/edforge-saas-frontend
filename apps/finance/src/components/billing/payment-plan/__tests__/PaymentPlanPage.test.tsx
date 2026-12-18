/**
 * The payment plan screen: starts from how the family has paid, each choice
 * of parts shows its amount, the fit line and the next term, parts on the
 * 5th; the principal or an admin starts it (POST instalment-plans), anyone
 * else works it out and passes it on; a plan already in effect is shown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { bsToGregorian } from '@aibrains/shared-types'
import en from '@edforge/i18n/locales/en/payments.json'

const TODAY = bsToGregorian(2083, 9, 1)
const s = vi.hoisted(() => ({
  approver: true,
  online: true,
  account: null as unknown,
  payments: [] as unknown[],
  plans: [] as unknown[],
  create: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => s.approver }))
vi.mock('@edforge/finance-services', () => ({
  useStudentAccounts: () => ({ data: s.account ? [s.account] : [], isLoading: false, error: null, refetch: vi.fn() }),
  usePayerPayments: () => ({ data: s.payments, isLoading: false }),
  useInstalmentPlans: () => ({ data: s.plans, isLoading: false, error: null, refetch: vi.fn() }),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useGradingPeriods: () => ({ data: [
    { periodId: 't2', termType: 'term', name: 'Term 2', startDate: bsToGregorian(2083, 6, 1), endDate: bsToGregorian(2083, 11, 30) },
    { periodId: 't3', termType: 'term', name: 'Term 3', startDate: bsToGregorian(2084, 1, 1), endDate: bsToGregorian(2084, 3, 30) },
  ] }),
  useCreateInstalmentPlan: () => ({ mutateAsync: s.create, isPending: false }),
}))
vi.mock('@edforge/ui', async (orig) => ({ ...((await orig()) as object), useOnlineStatus: () => s.online, useIsPhone: () => false, useTaskFrame: () => false }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (x: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => TODAY, useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', dateFormat: 'YYYY-MM-DD', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, timezone: 'Asia/Kathmandu' }),
}))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ studentId: 'stu-1' }),
  useNavigate: () => s.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="#account">{children}</a>,
}))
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

import { PaymentPlanPage } from '../PaymentPlanPage'

const P = en.paymentPlan
const pay = (m: number, d: number, amount: number) => ({ id: `p-${m}`, amount, status: 'completed', paidAt: `${bsToGregorian(2083, m, d)}T06:00:00Z`, createdAt: '' })

beforeEach(() => {
  s.approver = true
  s.online = true
  s.account = { id: 'acc-1', studentId: 'stu-1', studentName: 'Aayushma Mangsir', balance: 15800, daysLate: 45, gradeLevel: '6', familyId: 'fam-1' }
  s.payments = [pay(4, 6, 4100), pay(5, 5, 4000), pay(6, 8, 3800), pay(8, 7, 4200)]
  s.plans = []
  s.create.mockReset().mockResolvedValue({
    id: 'plan-1', schoolId: 'school-1', studentId: 'stu-1', state: 'active', totalPaidAtPlan: 0, balanceAtPlan: 15800, createdAt: '2026-12-16T05:00:00Z', createdBy: 'u',
    instalments: [1, 2, 3, 4].map((seq) => ({ seq, dueDate: bsToGregorian(2083, 8 + seq, 5), amount: 3950, state: 'upcoming' })),
  })
})
afterEach(cleanup)

describe('payment plan', () => {
  it('starts from how the family has paid, with the empty month', () => {
    render(<PaymentPlanPage />)
    const rhythm = screen.getByRole('region', { name: P.rhythm.title })
    expect(rhythm.textContent).toContain('This family has paid about NPR 4,100 a month, usually between the 5th and the 8th. Nothing came in Kartik.')
    expect(within(rhythm).getAllByRole('listitem')).toHaveLength(5)
  })

  it('with one month paid, says what came in, not "about X a month", and makes no fit claim', () => {
    s.payments = [pay(6, 8, 7900)]
    render(<PaymentPlanPage />)
    const rhythm = screen.getByRole('region', { name: P.rhythm.title })
    expect(rhythm.textContent).toContain('Payments came in 1 of the last five months, NPR 7,900 in all.')
    expect(rhythm.textContent).not.toContain('a month')
    expect(screen.queryByText(/fits how they have been paying/)).toBeNull()
    expect(screen.getByText(/There are too few months of payments to compare it with\./)).toBeTruthy()
  })

  it('offers 2 to 5 parts with the amount of each, four picked, and a fit line', () => {
    render(<PaymentPlanPage />)
    const four = screen.getByRole('radio', { name: /4 parts/ })
    expect(four.getAttribute('aria-checked')).toBe('true')
    expect(four.textContent).toContain('NPR 3,950 each')
    expect(screen.getByText(/NPR 3,950 a part fits how they have been paying, and it is all paid before Term 3 begins\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /2 parts/ }))
    expect(screen.getByText('NPR 7,900 a part is more than they have paid in any month lately.')).toBeTruthy()
  })

  it('the principal starts it: parts on the 5th of each month, adding up to what is owed', async () => {
    render(<PaymentPlanPage />)
    fireEvent.click(screen.getByRole('radio', { name: /3 parts/ }))
    fireEvent.click(screen.getByRole('button', { name: P.send }))
    await waitFor(() => expect(s.create).toHaveBeenCalledTimes(1))
    expect(s.create.mock.calls[0]![0]).toEqual({
      studentId: 'stu-1',
      instalments: [
        { dueDate: bsToGregorian(2083, 9, 5), amount: 5250 },
        { dueDate: bsToGregorian(2083, 10, 5), amount: 5250 },
        { dueDate: bsToGregorian(2083, 11, 5), amount: 5300 },
      ],
    })
    expect(await screen.findByRole('heading', { name: P.done.title })).toBeTruthy()
  })

  it('an accountant works it out and passes it on: no Start', () => {
    s.approver = false
    render(<PaymentPlanPage />)
    expect(screen.getByText(P.setsLead)).toBeTruthy()
    expect(screen.queryByRole('button', { name: P.send })).toBeNull()
  })

  it('says when the parts come up short, and adds the rest to the last part', () => {
    render(<PaymentPlanPage />)
    fireEvent.change(screen.getByLabelText('Part 4 amount'), { target: { value: '3450' } })
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('The parts add up to NPR 15,300')
    expect(alert.textContent).toContain('That is NPR 500 short of what is owed.')
    fireEvent.click(within(alert).getByRole('button', { name: P.addToLast }))
    expect((screen.getByLabelText('Part 4 amount') as HTMLInputElement).value).toBe('3,950')
  })

  it('cannot start parts that add up to more than is owed', () => {
    render(<PaymentPlanPage />)
    fireEvent.change(screen.getByLabelText('Part 1 amount'), { target: { value: '4950' } })
    expect(screen.getByRole('alert').textContent).toContain('NPR 1,000 more than is owed')
    expect((screen.getByRole('button', { name: P.send }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("says the server's refusal in plain words", async () => {
    s.create.mockRejectedValue({ response: { status: 400, data: { code: 'INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE' } } })
    render(<PaymentPlanPage />)
    fireEvent.click(screen.getByRole('button', { name: P.send }))
    expect(await screen.findByText(P.refused.INSTALMENT_PLAN_TOTAL_EXCEEDS_BALANCE)).toBeTruthy()
  })

  it('offline: the plan can be worked out, not started', () => {
    s.online = false
    render(<PaymentPlanPage />)
    expect(screen.getByText(P.offlineLead)).toBeTruthy()
    expect((screen.getByRole('button', { name: P.send }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows a plan already in effect instead of a new one', () => {
    s.plans = [{ id: 'plan-0', schoolId: 'school-1', studentId: 'stu-1', state: 'active', totalPaidAtPlan: 0, balanceAtPlan: 8000, remaining: 4000, createdAt: `${bsToGregorian(2083, 8, 1)}T05:00:00Z`, createdBy: 'u',
      instalments: [{ seq: 1, dueDate: bsToGregorian(2083, 8, 5), amount: 4000, state: 'kept', owed: 0 }, { seq: 2, dueDate: bsToGregorian(2083, 9, 5), amount: 4000, state: 'upcoming', owed: 4000 }] }]
    render(<PaymentPlanPage />)
    expect(screen.getByRole('heading', { name: P.active.title })).toBeTruthy()
    expect(screen.getByText(P.state.kept)).toBeTruthy()
    expect(screen.queryByRole('button', { name: P.send })).toBeNull()
  })
})
