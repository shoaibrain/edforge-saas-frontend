import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const asked = vi.hoisted(() => ({ followUps: [] as boolean[], exams: [] as unknown[] }))
vi.mock('@edforge/api-client/hooks', () => ({
  useAttendanceFollowUps: (_s: string, { canRead }: { canRead: boolean }) => {
    asked.followUps.push(canRead)
    return canRead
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
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<object>()), schoolToday: () => '2027-02-10' }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))

import { StaffLensPage } from '../StaffLensPage'

beforeEach(() => { asked.followUps = []; asked.exams = [] })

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
})
