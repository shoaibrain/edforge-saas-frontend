import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const read = vi.fn()
const switches = vi.fn()
const role = vi.fn()
const held = vi.fn()
const v2Page = vi.fn()

vi.mock('@edforge/api-client/hooks', () => ({ useNightAttendanceAlerts: (...args: unknown[]) => read(...args) }))
vi.mock('@edforge/api-client/features', () => ({ useFeatureSwitches: () => ({ isOn: switches }) }))
const online = vi.fn()
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useOnlineStatus: () => online() }))
vi.mock('@edforge/date-utils', () => ({ useSchoolToday: () => '2027-02-11' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key.split('.').pop() }) }))
vi.mock('../../../config/nav-v2', () => ({ v2Role: () => role(), v2FrameOn: () => true }))
vi.mock('../../../config/nav-v2-pages', () => ({ v2PageFor: () => v2Page() }))
vi.mock('../../../config/place-assignments', () => ({ useAssigned: () => ({ schoolId: 's1', held: held() }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (pick: (s: object) => unknown) => pick({ activeSchoolId: 's1' }) }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: {} }) }))

import MissingBoarders from '../MissingBoarders'

const answer = (absent: object[] = [], state = 'ready', notTaken: object[] = []) => ({ state, data: state === 'ready' ? { absent, notTaken } : undefined, stale: false, refetch: vi.fn() })
const olivia = { studentId: 'b14', studentName: 'Olivia Gordon', residenceId: 'r1', residenceName: 'Girls’ residence' }

beforeEach(() => {
  read.mockReset()
  read.mockImplementation(() => answer())
  switches.mockReturnValue(true)
  role.mockReturnValue('principal')
  held.mockReturnValue([])
  v2Page.mockReturnValue(null)
  online.mockReturnValue(true)
})

describe('MissingBoarders', () => {
  it.each(['admin', 'principal', 'vice-principal'])('shows the %s a child missing tonight, linked to that night', (who) => {
    role.mockReturnValue(who)
    read.mockImplementation((_: string, key: { date: string }) => answer(key.date === '2027-02-11' ? [olivia] : []))
    render(<MissingBoarders />)
    expect(screen.getByRole('link', { name: /Olivia Gordon/ })).toHaveAttribute('href', '/people/residence/night-attendance?residence=r1&night=2027-02-11')
  })

  it('still shows a child missed last night after midnight', () => {
    read.mockImplementation((_: string, key: { date: string }) => answer(key.date === '2027-02-10' ? [olivia] : [], 'ready', [{ residenceId: 'r1' }]))
    render(<MissingBoarders />)
    expect(screen.getByRole('link', { name: /Olivia Gordon/ })).toHaveAttribute('href', expect.stringContaining('night=2027-02-10'))
  })

  it('drops last night once tonight’s saved sheet has the child In', () => {
    read.mockImplementation((_: string, key: { date: string }) => answer(key.date === '2027-02-10' ? [olivia] : []))
    render(<MissingBoarders />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows the warden', () => {
    role.mockReturnValue('staff')
    held.mockReturnValue(['warden'])
    read.mockImplementation(() => answer([olivia]))
    render(<MissingBoarders />)
    expect(screen.getAllByRole('link', { name: /Olivia Gordon/ })).toHaveLength(1)
  })

  it('says it could not check, never that all are in', () => {
    read.mockImplementation(() => answer([], 'failed'))
    render(<MissingBoarders />)
    expect(screen.getByText(/unchecked/)).toBeInTheDocument()
  })

  it('leaves a leader to the v2 page, which lists them itself', () => {
    v2Page.mockReturnValue(() => null)
    render(<MissingBoarders />)
    expect(read).not.toHaveBeenCalled()
  })

  it.each([
    ['offline', false, 'loading', /unchecked/],
    ['still loading', true, 'loading', /checking/],
  ])('never looks like a clear day while %s', (_, on, state, words) => {
    online.mockReturnValue(on)
    read.mockImplementation(() => answer([], state))
    render(<MissingBoarders />)
    expect(screen.getByText(words)).toBeInTheDocument()
  })

  it('asks nothing for a person who may not know', () => {
    role.mockReturnValue('teacher')
    render(<MissingBoarders />)
    expect(read).not.toHaveBeenCalled()
  })

  it('asks nothing while night attendance is switched off', () => {
    switches.mockReturnValue(false)
    render(<MissingBoarders />)
    expect(read).not.toHaveBeenCalled()
  })
})
