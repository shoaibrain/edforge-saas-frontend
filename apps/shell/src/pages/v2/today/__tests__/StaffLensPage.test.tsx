import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const asked = vi.hoisted(() => ({ followUps: [] as boolean[], exams: [] as unknown[], follow: {} as { state?: string; stale?: boolean; data?: object }, watch: { state: 'off' } as { state: string; data?: object } }))
vi.mock('@edforge/api-client/hooks', () => ({
  useWatchList: (_s: string, { canRead }: { canRead: boolean }) => ({ refetch: () => {}, ...(canRead ? asked.watch : { state: 'refused' }) }),
  useAttendanceFollowUps: (_s: string, { canRead }: { canRead: boolean }) => {
    asked.followUps.push(canRead)
    return canRead && asked.follow.state
      ? { refetch: () => {}, ...asked.follow, data: asked.follow.data && { date: '2027-02-10', schoolDays: [], total: 0, hasMore: false, items: [], ...asked.follow.data } }
      : canRead
      ? { state: 'ready', data: { date: '2027-02-10', schoolDays: ['2027-02-08', '2027-02-09', '2027-02-10'], total: 1, hasMore: false, items: [{ studentId: 's1', studentName: 'Isaac Lawson', gradeLevel: '10', absentDates: ['2027-02-08', '2027-02-09', '2027-02-10'], absentToday: true }] } }
      : { state: 'off' }
  },
}))
vi.mock('../useComingUp', () => ({
  useComingUp: (...args: unknown[]) => {
    asked.exams.push(args[5])
    return { state: 'ready', view: { summary: '', count: 21, rows: [{ key: 't', time: '9:00 AM', per: 'Tuesday', title: 'First aid training' }] } }
  },
}))
vi.mock('../useSchoolClock', () => ({ useSchoolClock: () => '10:48' }))
vi.mock('../useTermName', () => ({ useTermName: () => 'Winter term' }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [{ id: 's' }], isLoading: false }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))

import { StaffLensPage } from '../StaffLensPage'

beforeEach(() => { asked.followUps = []; asked.exams = []; asked.follow = {}; asked.watch = { state: 'off' } })

describe('the nurse’s and counselor’s Today', () => {
  it('gives the counselor the absences with no note and what is coming up, and no notes line', () => {
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('link', { name: /Isaac Lawson, Grade 10/ })).toHaveTextContent('Absent Monday to today · no note yet')
    expect(screen.getByText('Your next 1 thing outside meetings.')).toBeInTheDocument()
    expect(screen.queryByText(/read your notes/)).toBeNull()
    expect(screen.queryByText(/meetings booked|Your day/)).toBeNull()
  })

  it('asks no attendance or exam read for the nurse, and draws no health room it can’t fill', () => {
    render(<StaffLensPage lens="nurse" schoolId="s" href={(to) => `/${to}`} />)
    expect(asked.followUps.every((x) => x === false)).toBe(true)
    expect(asked.exams[0]).toEqual({ withExams: false })
    expect(screen.getByText('First aid training')).toBeInTheDocument()
    expect(screen.queryByText(/Health room|Watch today|To follow up/)).toBeNull()
  })

  it('speaks of absences alone when the whole list is empty, since referrals are not read', () => {
    asked.follow = { state: 'ready', data: {} }
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('No absences are waiting for a note.')).toBeInTheDocument()
    expect(screen.queryByText(/No one needs following up/)).toBeNull()
  })

  it.each([
    ['did not load', { state: 'failed' }],
    ['is partial', { state: 'ready', data: { partial: true } }],
    ['has more pages', { state: 'ready', data: { hasMore: true, total: 3 } }],
    ['could not refresh', { state: 'ready', stale: true, data: {} }],
  ])('never reads as empty when the list %s', (_, follow) => {
    asked.follow = follow
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText(/Couldn't load who needs following up/)).toBeInTheDocument()
    expect(screen.queryByText(/No absences are waiting|No one needs following up/)).toBeNull()
  })

  const watched = (studentId: string, studentName: string, reasons: object[]) => ({ studentId, studentName, gradeLevel: '10', sectionLetter: 'A', reasons })
  const added = { rule: 'added', addedBy: 'me', addedAt: '2027-02-02T10:00:00Z', mine: true }

  it('adds watch-list students over a school line, and See all lists everyone followed', () => {
    asked.watch = { state: 'ready', data: { mineTotal: 2, items: [watched('s2', 'Nora Brown', [added, { rule: 'absent_days', value: 4, line: 3 }]), watched('s3', 'Ava Hernandez', [added])] } }
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByRole('link', { name: /Nora Brown, Grade 10 A/ })).toHaveTextContent('Absent 4 days this month')
    expect(screen.queryByText(/Ava Hernandez/)).toBeNull()
    expect(screen.getByText('You follow 2 students')).toBeInTheDocument()
    fireEvent.click(screen.getByText('See all'))
    expect(screen.getByRole('link', { name: /Ava Hernandez/ })).toHaveTextContent('Added by you on Feb 2')
  })

  it('says the list may be missing students when the watch list did not load', () => {
    asked.watch = { state: 'failed' }
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('This list may be missing students.')).toBeInTheDocument()
  })

  it('says a partial list may be missing students', () => {
    const item = { studentId: 's1', studentName: 'Isaac Lawson', absentDates: ['2027-02-10'], absentToday: true }
    asked.follow = { state: 'ready', data: { partial: true, total: 1, items: [item] } }
    render(<StaffLensPage lens="counselor" schoolId="s" href={(to) => `/${to}`} />)
    expect(screen.getByText('This list may be missing students.')).toBeInTheDocument()
  })
})
