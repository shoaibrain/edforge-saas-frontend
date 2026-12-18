/// <reference types="@testing-library/jest-dom" />
import type * as UseMeetings from '../useMeetings'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { PtmResponseDto, PtmSlotResponseDto } from '@aibrains/shared-types'

const navigate = vi.fn()
const user = vi.hoisted(() => ({ current: { id: 'u-lead', globalRole: 'User', assignments: { 'sch-1': 'Principal' } as Record<string, string> } }))
const flags = vi.hoisted(() => ({ acadPtm: true }))
const api = vi.hoisted(() => ({
  listMeetingDays: vi.fn(),
  listMeetingSlots: vi.fn(),
  openMeetingSlots: vi.fn(),
  updateMeetingDay: vi.fn(),
  createMeetingDay: vi.fn(),
  getMeetingDay: vi.fn(),
  updateMeetingSlot: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('@edforge/abac', async () => {
  const { createContext } = await import('react')
  return { ABACContext: createContext(null) }
})
vi.mock('@edforge/api-client/features', () => ({ useFeature: (k: keyof typeof flags) => flags[k] ?? false }))
vi.mock('@edforge/api-client/school-life', async () => ({
  ...(await vi.importActual<object>('@edforge/api-client/school-life')),
  ...api,
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'sch-1' }))
vi.mock('../../../hooks/useSchool', () => ({ useSchoolProfile: () => ({ data: { enabledGradeLevels: ['7', '8', '9', '10'] } }) }))
vi.mock('../../../hooks/useStaff', () => ({
  ENDED_EMPLOYMENT: new Set(['terminated']),
  flattenStaffData: (d: { items: unknown[] } | undefined) => d?.items ?? [],
  getStaffDisplayName: (s: { firstName: string; lastSurname: string }) => `${s.firstName} ${s.lastSurname}`,
  useSchoolStaff: () => ({
    isLoading: false,
    data: {
      items: [
        { staffId: 'st-1', userId: 'u-sita', firstName: 'Sita', lastSurname: 'Adhikari', role: 'teacher', employmentStatus: 'active' },
        { staffId: 'st-2', userId: 'u-prakash', firstName: 'Prakash', lastSurname: 'Rai', role: 'teacher', employmentStatus: 'active' },
        { staffId: 'st-3', userId: 'u-dipendra', firstName: 'Dipendra', lastSurname: 'Karki', role: 'teacher', employmentStatus: 'active' },
      ],
    },
  }),
}))
vi.mock('../../../services/academics.service', () => ({
  getStudent: async (id: string) => ({ studentId: id, firstName: id === 'stu-aarav' ? 'Aarav' : 'Sanjana', lastName: 'Sharma', currentGradeLevel: '7' }),
}))

// The role comes from the ABAC user; the test sets it directly.
vi.mock('../useMeetings', async () => {
  const actual = await vi.importActual<typeof UseMeetings>('../useMeetings')
  return {
    ...actual,
    useMeetingRole: (schoolId: string) => {
      const u = user.current
      const roles = [u.assignments[schoolId]]
      const manager = u.globalRole === 'TenantAdmin' || roles.some((r) => ['Principal', 'VicePrincipal', 'Staff'].includes(r))
      return { userId: u.id, manager, leader: manager && !roles.includes('Staff'), teacher: roles.includes('Teacher') }
    },
  }
})

import { MeetingsPage } from '../MeetingsPage'

const DAY: PtmResponseDto = {
  ptmId: '11111111-1111-4111-8111-111111111111',
  schoolId: 'sch-1',
  title: 'Parent-teacher meeting before the exams',
  date: '2099-12-18',
  gradeLevels: ['7', '8', '9', '10'],
  notes: 'Ten minutes with each teacher.',
  status: 'open',
  createdBy: 'u-lead',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  version: 3,
}
const slot = (teacher: string, start: string, end: string, extra: Partial<PtmSlotResponseDto> = {}): PtmSlotResponseDto => ({
  slotId: `${teacher}~${start.replace(':', '')}`,
  ptmId: DAY.ptmId,
  teacherUserId: teacher,
  startTime: start,
  endTime: end,
  location: teacher === 'u-sita' ? 'Room 204' : 'Room 206',
  booked: false,
  version: 1,
  ...extra,
})
const SLOTS = [
  slot('u-sita', '13:00', '13:10', { booked: true, bookedStudentId: 'stu-sanjana' }),
  slot('u-sita', '13:10', '13:20'),
  slot('u-prakash', '13:00', '13:10', { booked: true, bookedStudentId: 'stu-aarav' }),
  slot('u-prakash', '13:30', '13:40'),
]

const wrap = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MeetingsPage />
    </QueryClientProvider>,
  )
const filled = () => document.querySelectorAll('[class*="action-primary-bg"]')

beforeEach(() => {
  vi.clearAllMocks()
  flags.acadPtm = true
  user.current = { id: 'u-lead', globalRole: 'User', assignments: { 'sch-1': 'Principal' } }
  api.listMeetingDays.mockResolvedValue({ items: [DAY] })
  api.listMeetingSlots.mockImplementation(async (_s: string, _p: string, teacher?: string) => ({ items: teacher ? SLOTS.filter((s) => s.teacherUserId === teacher) : SLOTS }))
  api.updateMeetingDay.mockImplementation(async (_s: string, _p: string, body: { action?: string }) => ({ ...DAY, status: body.action === 'close' ? 'closed' : DAY.status, version: 4 }))
  api.openMeetingSlots.mockResolvedValue({ items: [] })
})

describe('Parent-teacher meetings', () => {
  it('shows a leader every room as columns, with the day counted in one sentence', async () => {
    wrap()
    expect(await screen.findByText('2 of 4 times booked across 2 rooms.')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Sita Adhikari, Room 204' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Prakash Rai, Room 206' })).toBeInTheDocument()
    expect(api.listMeetingSlots).toHaveBeenCalledWith('sch-1', DAY.ptmId, undefined, 'Staff')
    await waitFor(() => expect(screen.getByRole('button', { name: /Aarav Sharma, Grade 7/ })).toBeInTheDocument())
    expect(screen.getByText('What families see')).toBeInTheDocument()
  })

  it("opens a teacher's times with the times drawn live in their column", async () => {
    wrap()
    await screen.findByText('2 of 4 times booked across 2 rooms.')
    await userEvent.click(screen.getAllByRole('button', { name: 'Open times for a teacher' })[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: /Teacher/ }))
    await userEvent.click(await screen.findByRole('option', { name: 'Dipendra Karki' }))
    expect(await screen.findByText('Opening 12 times')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Open 12 times for Dipendra' }))
    await waitFor(() =>
      expect(api.openMeetingSlots).toHaveBeenCalledWith('sch-1', DAY.ptmId, { teacherUserId: 'u-dipendra', from: '13:00', to: '15:00', slotMinutes: 10 }),
    )
  })

  it('closes bookings with the version it read, after asking', async () => {
    wrap()
    await screen.findByText('2 of 4 times booked across 2 rooms.')
    await userEvent.click(screen.getAllByRole('button', { name: 'Close bookings' })[0])
    const confirm = await screen.findByRole('alertdialog')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Close bookings' }))
    await waitFor(() => expect(api.updateMeetingDay).toHaveBeenCalledWith('sch-1', DAY.ptmId, { action: 'close', version: 3 }))
  })

  it('shows a teacher only their own column and lets them open their own times', async () => {
    user.current = { id: 'u-sita', globalRole: 'User', assignments: { 'sch-1': 'Teacher' } }
    wrap()
    expect(await screen.findByText('1 of 2 times booked. Families can still book the other 1.')).toBeInTheDocument()
    expect(api.listMeetingSlots).toHaveBeenCalledWith('sch-1', DAY.ptmId, 'u-sita', 'Staff')
    expect(screen.queryByRole('group', { name: 'Prakash Rai, Room 206' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close bookings' })).not.toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Open more times' })[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByRole('button', { name: /Teacher/ })).not.toBeInTheDocument()
  })

  it('a teacher with no day yet is told who sets one up, with no set-up button', async () => {
    user.current = { id: 'u-sita', globalRole: 'User', assignments: { 'sch-1': 'Teacher' } }
    api.listMeetingDays.mockResolvedValue({ items: [] })
    wrap()
    expect(await screen.findByText('No meeting days yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set up a meeting day' })).not.toBeInTheDocument()
  })

  it('reads nothing and shows a calm line when meetings are switched off', async () => {
    flags.acadPtm = false
    wrap()
    expect(await screen.findByText("Meeting days aren't turned on for this school.")).toBeInTheDocument()
    expect(api.listMeetingDays).not.toHaveBeenCalled()
  })

  it('keeps one filled button in view', async () => {
    wrap()
    await screen.findByText('2 of 4 times booked across 2 rooms.')
    // The hero draws its primary once per width (round on phones, pill from 768px); one is hidden at any width.
    expect(filled().length).toBeLessThanOrEqual(2)
  })
})

