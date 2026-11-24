/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type * as UI from '@edforge/ui'
import { StudentReportsPage } from '../StudentReportsPage'

let archetype = 'PABSON'
let snapshots: unknown[] = []
const create = vi.fn()
const preflight = vi.fn()
const getDownload = vi.fn()
const transition = vi.fn()
const download = vi.fn()
const pending = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: s, ...rest }: { children: ReactNode; to: string; search?: Record<string, string> }) => (
    <a href={`${to}${s && Object.keys(s).length ? `?${new URLSearchParams(s)}` : ''}`} {...rest}>{children}</a>
  ),
}))
vi.mock('@edforge/ui', async (importOriginal) => {
  const ui = await importOriginal<typeof UI>()
  return { ...ui, DateInput: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => <ui.Input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} /> }
})
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype }) }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ edit: true }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => pending(...a) }))
vi.mock('../../../../lib/school/classrooms', () => ({ downloadCsv: (...a: unknown[]) => download(...a) }))
vi.mock('../../YearChip', () => ({ YearChip: () => <span>year chip</span> }))
vi.mock('../../../reports/government-reports.helpers', () => ({ triggerBrowserDownload: vi.fn() }))
vi.mock('../../../../hooks/useSchool', () => ({
  useSchoolProfile: () => ({ data: { emisSchoolCode: '123456789' } }),
  useAcademicYears: () => ({ data: [{ yearId: 'y83', name: '2083', isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
}))
let moves: { items: unknown[]; counts: { entries: number; exits: number } | null; isLoading: boolean; error: unknown } = { items: [], counts: null, isLoading: false, error: null }
const movementsAsked = vi.fn()
vi.mock('../../../../hooks/useEnrollments', () => ({
  useMovements: (...a: unknown[]) => {
    movementsAsked(...a)
    return moves
  },
}))
vi.mock('../../../../hooks/useReportingSnapshots', () => ({
  useReportingSnapshots: () => ({ data: { snapshots } }),
  useReportingSnapshotPoll: () => ({}),
  usePreflightReportingSnapshot: () => ({ mutateAsync: preflight, isPending: false }),
  useCreateReportingSnapshot: () => ({ mutateAsync: create, isPending: false }),
  useReportingSnapshotDownload: () => ({ mutateAsync: getDownload, isPending: false }),
  useTransitionReportingSnapshot: () => ({ mutate: transition, isPending: false }),
}))
vi.mock('../useStudentsData', () => ({
  useStudentsData: () => ({
    today: '2026-11-18',
    students: [
      { studentId: '1', firstName: 'Asha', lastName: 'Rai', currentGradeLevel: '10', status: 'active', studentNumber: 'S-1', gender: 'female', guardians: [{ firstName: 'Dil', lastName: 'Rai', relationship: 'mother' }] },
      { studentId: '2', firstName: 'Zz', lastName: 'Costredesign', currentGradeLevel: '2', status: 'active', studentNumber: 'S-2' },
      { studentId: '3', firstName: 'Kiran', lastName: 'Lama', currentGradeLevel: '5', status: 'pending' },
    ],
    families: [],
    classroomsOf: new Map(),
    loading: { roster: false },
  }),
}))

beforeEach(() => {
  archetype = 'PABSON'
  snapshots = []
  for (const m of [create, preflight, getDownload, transition, download, pending, movementsAsked]) m.mockReset()
  moves = { items: [], counts: null, isLoading: false, error: null }
  create.mockResolvedValue({ snapshotId: 'new' })
})

const card = (name: RegExp) => screen.getByRole('article', { name })

describe('StudentReportsPage', () => {
  it('holds the census back while test records would be counted, until removed or ticked', async () => {
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    const census = card(/Enrollment census, 2083/)
    expect(census).toHaveTextContent('1 pending admission is left out (not enrolled yet).')
    expect(census).toHaveTextContent('1 record looks like a test and is enrolled, so it would be counted (Zz Costredesign).')
    expect(within(census).getByRole('link', { name: 'Remove them in Enrollments' })).toHaveAttribute('href', '/students?tab=enrollments&stage=enrolled')
    expect(within(census).getByRole('button', { name: 'Make it' })).toBeDisabled()
    await user.click(within(census).getByLabelText('Count the 1 anyway'))
    await user.click(within(census).getByRole('button', { name: 'Make it' }))
    expect(create).toHaveBeenCalledWith({ templateId: 'IEMIS_NPL_CEHRD_FLASH_I', academicYearBs: '2083', schoolId: 'school-1' })
    expect(within(card(/Outcomes and attendance, 2083/)).getByRole('button', { name: 'Make it' })).toBeEnabled()
  })

  it('shows the latest version with its status, actions and the submissions list', async () => {
    snapshots = [
      { snapshotId: 'a', templateId: 'IEMIS_NPL_CEHRD_FLASH_I', academicYearBs: '2083', status: 'submitted', createdAt: '2026-06-07', rowCount: 250 },
      { snapshotId: 'b', templateId: 'IEMIS_NPL_CEHRD_FLASH_I', academicYearBs: '2083', status: 'generated', createdAt: '2026-07-31', generatedAt: '2026-07-31', rowCount: 255 },
      { snapshotId: 'c', templateId: 'IEMIS_NPL_CEHRD_FLASH_I', academicYearBs: '2083', status: 'generated', createdAt: '2026-08-01', dryRun: true },
    ]
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    const census = card(/Enrollment census, 2083/)
    expect(census).toHaveTextContent('Last made July 31, 2026 · 255 students · Made')
    await user.click(within(census).getByRole('button', { name: 'Mark submitted' }))
    expect(transition).toHaveBeenCalledWith({ snapshotId: 'b', schoolId: 'school-1', nextStatus: 'submitted' })
    expect(within(census).getByRole('button', { name: /Make a new version/ })).toBeInTheDocument()
    const subs = screen.getByRole('region', { name: 'Submissions for 2083' })
    expect(within(subs).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Enrollment census, 2083 · 255 students · made July 31, 2026Made',
      'Enrollment census, 2083 (earlier version) · 250 students · made June 7, 2026Submitted',
    ])
  })

  it('shows only the everyday lists outside archetypes with official returns, and builds a class list', async () => {
    archetype = 'GENERIC'
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    expect(screen.queryByRole('heading', { name: 'Official returns' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Make lists' }))
    await user.click(within(screen.getByRole('region', { name: 'Class lists' })).getByRole('button', { name: 'Download' }))
    expect(download.mock.calls[0][0].split('\n')).toEqual(['Grade,Student,Student ID,Gender,Grade', 'Grade 2,Zz Costredesign,S-2,,Grade 2', 'Grade 10,Asha Rai,S-1,Girl,Grade 10'])
    await user.click(screen.getByRole('button', { name: 'Make list' }))
    await user.click(within(screen.getByRole('region', { name: 'Guardian contacts' })).getByRole('button', { name: 'Download' }))
    expect(pending).toHaveBeenCalledWith('Guardian contacts', ['GET /academics/schools/:s/guardians · guardian phones for the contacts list'])
  })

  it('reads who joined and left from the server for the chosen dates, with its counts, and downloads them', async () => {
    archetype = 'GENERIC'
    moves = {
      items: [
        { kind: 'entry', date: '2026-05-07', studentId: '1', studentName: 'Asha Rai', gradeLevel: '10', academicYearId: 'y83', enrollmentId: 'e1', enrollmentType: 'transfer' },
        { kind: 'exit', date: '2026-08-01', studentId: '5', studentName: 'Old Leaver', gradeLevel: '5', academicYearId: 'y83', enrollmentId: 'e2', exitStatus: 'withdrawn', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated' },
      ],
      counts: { entries: 1, exits: 1 },
      isLoading: false,
      error: null,
    }
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    await user.click(screen.getByRole('button', { name: 'Choose dates' }))
    const region = screen.getByRole('region', { name: 'Joined and left' })
    expect(movementsAsked).toHaveBeenLastCalledWith('school-1', '2026-04-14', '2026-11-18', true)
    expect(region).toHaveTextContent('1 joined · 1 left')
    await user.click(within(region).getByRole('button', { name: 'Download' }))
    expect(download.mock.calls[0][0].split('\n').slice(1)).toEqual(['"May 7, 2026",Asha Rai,Grade 10,Joined,Transfer in', '"August 1, 2026",Old Leaver,Grade 5,Left,Withdrew · moved away'])
  })

  it('asks for a range the server accepts, and says when it cannot load', async () => {
    archetype = 'GENERIC'
    const user = userEvent.setup()
    const view = render(<StudentReportsPage />)
    await user.click(screen.getByRole('button', { name: 'Choose dates' }))
    const from = screen.getByRole('textbox', { name: 'From' })
    await user.clear(from)
    await user.type(from, '2025-01-01')
    const region = screen.getByRole('region', { name: 'Joined and left' })
    expect(region).toHaveTextContent('Choose a From date before the To date, at most 400 days apart.')
    expect(movementsAsked).toHaveBeenLastCalledWith('school-1', '2025-01-01', '2026-11-18', false)
    expect(within(region).getByRole('button', { name: 'Download' })).toBeDisabled()

    await user.clear(from)
    await user.type(from, '2026-04-14')
    moves = { items: [], counts: null, isLoading: false, error: Object.assign(new Error('Refused'), { response: { status: 403, data: { statusCode: 403, code: 'MOVEMENTS_STAFF_ONLY', message: 'Movements are read by school staff' } } }) }
    view.rerender(<StudentReportsPage />)
    expect(screen.getByRole('region', { name: 'Joined and left' })).toHaveTextContent('Only school staff can see who joined and left.')
  })
})
