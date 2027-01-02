import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const read = vi.fn()
const switches = vi.fn()
const role = vi.fn()
const held = vi.fn()
const v2Page = vi.fn()
const online = vi.fn()

vi.mock('@edforge/api-client/hooks', () => ({
  useNightAttendanceAlerts: (school: string, key: { date: string }, access: { canRead: boolean }) =>
    access.canRead ? read(school, key) : { state: 'off', refetch: vi.fn() },
}))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: switches }) }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useOnlineStatus: () => online() }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-10' }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, vars?: Record<string, unknown>) => [key.split('.').pop(), ...Object.values(vars ?? {})].join(' '),
  }),
}))
vi.mock('../../../config/nav-v2', () => ({ v2Role: () => role(), v2FrameOn: () => true }))
vi.mock('../../../config/nav-v2-pages', () => ({ v2PageFor: () => v2Page() }))
vi.mock('../../../config/place-assignments', () => ({ useAssigned: () => ({ schoolId: 's1', held: held() }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (pick: (s: object) => unknown) => pick({ activeSchoolId: 's1' }) }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: {} }) }))

import MissingBoarders from '../MissingBoarders'

const olivia = { studentId: 'b14', studentName: 'Olivia Gordon', residenceId: 'r1', residenceName: 'Girls’ residence' }
const peter = { studentId: 'b2', studentName: 'Peter Kennedy', residenceId: 'r2', residenceName: 'Boys’ residence' }
const girls = { residenceId: 'r1', residenceName: 'Girls’ residence', residents: 36 }
type Night = { absent?: object[]; notTaken?: object[]; state?: string }
const answer = ({ absent = [], notTaken = [], state = 'ready' }: Night = {}, date = '2027-02-10') => ({ state, data: state === 'ready' ? { date, absent, notTaken } : undefined, stale: false, refetch: vi.fn() })
const nights = (byDate: Record<string, Night>) => read.mockImplementation((_: string, key: { date: string }) => answer(byDate[key.date], key.date))

beforeEach(() => {
  read.mockReset()
  read.mockImplementation(() => answer())
  switches.mockReturnValue(true)
  role.mockReturnValue('principal')
  held.mockReturnValue([])
  v2Page.mockReturnValue(null)
  online.mockReturnValue(true)
})

describe('the night alert on Today', () => {
  it.each(['admin', 'principal', 'vice-principal'])('tells the %s who is missing, with the way to that night', (who) => {
    role.mockReturnValue(who)
    nights({ '2027-02-09': { absent: [olivia] }, '2027-02-10': { notTaken: [girls] } })
    render(<MissingBoarders />)
    expect(screen.getByRole('heading', { name: 'one Olivia Gordon' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /openLastNight/ })).toHaveAttribute('href', '/people/residence/night-attendance?residence=r1&night=2027-02-09')
  })

  it('counts two residences and gives each its own button', () => {
    nights({ '2027-02-10': { absent: [olivia, peter] } })
    render(<MissingBoarders />)
    expect(screen.getByRole('heading', { name: 'many 2' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /openTonight/ })).toHaveLength(2)
  })

  it('says a residence took none last night, and names who was missing the night before', () => {
    nights({ '2027-02-10': { notTaken: [girls] }, '2027-02-09': { notTaken: [girls] }, '2027-02-08': { absent: [olivia] } })
    render(<MissingBoarders />)
    expect(screen.getByRole('heading', { name: 'noneTitle Girls’ residence' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'openOlder Monday' })).toHaveAttribute('href', expect.stringContaining('night=2027-02-08'))
  })

  it('shows nothing once tonight’s saved sheet has the child In', () => {
    nights({ '2027-02-09': { absent: [olivia] } })
    const { container } = render(<MissingBoarders />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows the warden', () => {
    role.mockReturnValue('staff')
    held.mockReturnValue(['warden'])
    nights({ '2027-02-10': { absent: [olivia] } })
    render(<MissingBoarders />)
    expect(screen.getByRole('heading', { name: 'one Olivia Gordon' })).toBeInTheDocument()
  })

  it.each([
    ['the read fails', true, 'failed'],
    ['offline', false, 'ready'],
  ])('never looks like a clear day when %s', (_, on, state) => {
    online.mockReturnValue(on)
    read.mockImplementation(() => answer({ state }))
    render(<MissingBoarders />)
    expect(screen.getByText('uncheckedTitle')).toBeInTheDocument()
  })

  it('says it is checking while the reads are on their way, without calling that a failure', () => {
    read.mockImplementation(() => answer({ state: 'loading' }))
    render(<MissingBoarders />)
    expect(screen.getByRole('status')).toHaveTextContent('checking')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('leaves a leader to the v2 page, which shows the card itself', () => {
    v2Page.mockReturnValue(() => null)
    render(<MissingBoarders />)
    expect(read).not.toHaveBeenCalled()
  })

  it('asks nothing for a person who may not know', () => {
    role.mockReturnValue('teacher')
    render(<MissingBoarders />)
    expect(read).not.toHaveBeenCalled()
  })

  it('shows nothing, not an error, while night attendance is switched off', () => {
    switches.mockReturnValue(false)
    online.mockReturnValue(false)
    const { container } = render(<MissingBoarders />)
    expect(container).toBeEmptyDOMElement()
    expect(read).not.toHaveBeenCalled()
  })
})
