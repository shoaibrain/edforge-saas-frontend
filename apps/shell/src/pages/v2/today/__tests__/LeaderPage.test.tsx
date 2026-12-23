import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type * as Hooks from '@edforge/api-client/hooks'
// Alder Ridge School at 10:48 AM, Wednesday February 10 2027: the admin's Today (admin23 dump).
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => () => true }))
vi.mock('@edforge/api-client/hooks', async (orig) => {
  const real = await orig<typeof Hooks>()
  return {
    ...real,
    useStudentsEnrolled: () => real.known(438),
    useAttendanceToday: () => ({ in: real.known(412) }),
    useStaffToday: () => ({ in: real.known(44), onStaff: real.known(48) }),
  }
})
vi.mock('@edforge/finance-services', async () => {
  const { known } = await import('@edforge/api-client/hooks')
  return {
    usePaymentsSummary: (_s: string, p: { from: string; to: string }) => ({ data: p.from === p.to ? { totalCount: 14, netCollected: 38400 } : { totalCount: 60, netCollected: 273200 } }),
    useLateBills: () => ({ count: known(24), amount: known(143280) }),
  }
})
vi.mock('../../../../hooks/useHomeData', () => ({ useHomeAcademicYear: () => ({ data: { yearId: 'y' } }) }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver', weekStartsOn: 'sunday' }) }))
vi.mock('../../../../components/today/useTodayContent', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../../../../components/home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('../useLeaderDay', () => ({
  useLeaderDay: () => ({
    state: 'ready', offClock: [], inSession: 26,
    rows: [{ key: 'p1', time: '9:30 AM', name: 'Period 1', st: 'past', items: [{ key: 'nm', title: 'Grade 9 B and Grade 7 A didn’t take attendance', sub: 'Period 1 ended at 10:15 AM. Their teachers are Richard Brennan and Bella Rivera.', tone: 'warning', action: { label: 'See the 2 classes', look: 'tonal', to: 'classes/list#not-marked' } }] }],
  }),
}))

import { LeaderPage } from '../LeaderPage'

describe('LeaderPage (admin)', () => {
  it('draws the title, the lead, the figures, the day, the jobs, late invoices and the counter', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    expect(screen.getByText('This morning, so far')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '412 of 438 students are in' })).toBeInTheDocument()
    for (const v of ['$273,200', '44 of 48', '26']) expect(screen.getByText(v)).toBeInTheDocument()
    expect(screen.getByText('Grade 9 B and Grade 7 A didn’t take attendance')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the 2 classes' })).toHaveAttribute('href', '/classes/list#not-marked')
    expect(screen.getByRole('navigation', { name: 'Your usual jobs' }).textContent).toBe('Take a paymentAdmit a studentMessage parents')
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See 24 late invoices' })).toHaveAttribute('href', '/accounts/by-bill#late')
    expect(screen.getByText('14 payments, $38,400, as of 10:48 AM.')).toBeInTheDocument()
  })

  it('gives the vice principal no money: no payment job, no late invoices, no counter', () => {
    render(<LeaderPage persona="vice-principal" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.queryByText('Take a payment')).toBeNull()
    expect(screen.queryByText('24 invoices are late')).toBeNull()
    expect(screen.queryByText(/payments, \$/)).toBeNull()
    expect(screen.queryByText('$273,200')).toBeNull()
  })

  it('leaves a button off while nothing on uat opens its place (TD-1)', () => {
    render(<LeaderPage persona="admin" schoolId="s" href={(to) => (to.startsWith('accounts') || to === 'admit' ? null : `/${to}`)} />)
    expect(screen.getByText('24 invoices are late')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'See 24 late invoices' })).toBeNull()
    expect(screen.queryByText('Admit a student')).toBeNull()
  })
})
