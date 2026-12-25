/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import type * as UI from '@edforge/ui'
import { StudentReportsPage } from '../StudentReportsPage'

let archetype = 'PABSON'
let calendar = 'gregorian'
let yearName = '2083'
let snapshots: unknown[] = []
const create = vi.fn()
const preflight = vi.fn()
const getDownload = vi.fn()
const transition = vi.fn()
const download = vi.fn()
const apiGet = vi.fn()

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
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['admin'], useResourcePermissions: () => ({ edit: true }) }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: calendar } }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: (...a: unknown[]) => apiGet(...a), apiPost: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('../../../../lib/school/classrooms', () => ({ downloadCsv: (...a: unknown[]) => download(...a) }))
vi.mock('../../YearChip', () => ({ YearChip: () => <span>year chip</span> }))
vi.mock('../../../reports/government-reports.helpers', () => ({ triggerBrowserDownload: vi.fn() }))
vi.mock('../../../../hooks/useSchool', () => ({
  useSchoolProfile: () => ({ data: { emisSchoolCode: '123456789' } }),
  useAcademicYears: () => ({ data: [{ yearId: 'y83', name: yearName, isCurrent: true, startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useCurrentAcademicYear: () => ({ data: { yearId: 'y83', name: '2083', isCurrent: true } }),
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
const classroomsAsked = vi.fn()
vi.mock('../useStudentsData', () => ({
  useStudentClassrooms: (...a: unknown[]) => {
    classroomsAsked(...a)
    return { sections: [], classroomsOf: new Map(), classrooms: null, loading: false }
  },
  useAllStudents: () => ({
    today: '2026-11-18',
    students: [
      { studentId: '1', firstName: 'Asha', lastName: 'Rai', currentGradeLevel: '10', status: 'active', studentNumber: 'S-1', gender: 'female', guardians: [{ guardianId: 'g1', firstName: 'Dil', lastName: 'Rai', relationship: 'mother', hasPhone: true }, { guardianId: 'g2', firstName: 'Om', lastName: 'Rai', relationship: 'father', hasPhone: false }] },
      { studentId: '2', firstName: 'Zz', lastName: 'Costredesign', currentGradeLevel: '2', status: 'active', studentNumber: 'S-2' },
      { studentId: '3', firstName: 'Kiran', lastName: 'Lama', currentGradeLevel: '5', status: 'pending' },
    ],
    total: 3,
    loading: false,
  }),
}))

beforeEach(() => {
  archetype = 'PABSON'
  calendar = 'gregorian'
  yearName = '2083'
  snapshots = []
  for (const m of [create, preflight, getDownload, transition, download, apiGet, movementsAsked, classroomsAsked]) m.mockReset()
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

  it('names the return for the school year in BS, not the AD year in the academic year name', () => {
    calendar = 'bikram_sambat'
    yearName = '2026 Academic Year'
    render(<StudentReportsPage />)
    expect(card(/Enrollment census, 2083/)).toBeInTheDocument()
    expect(card(/Outcomes and attendance, 2083/)).toBeInTheDocument()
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
  })

  it('reads no classroom rosters until a class list by classroom is asked for (NET-5)', async () => {
    archetype = 'GENERIC'
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    expect(classroomsAsked).toHaveBeenCalled()
    expect(classroomsAsked.mock.calls.every((c) => c[2] === false)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Make lists' }))
    expect(classroomsAsked.mock.calls.every((c) => c[2] === false)).toBe(true)
  })

  it("fills each guardian's phone from the guardian directory, by that guardian's own row, and says who has none", async () => {
    archetype = 'GENERIC'
    apiGet.mockResolvedValue({
      items: [
        { key: 'k1', firstName: 'Dil', lastName: 'Rai', phone: '9841000001', contactMasked: false, linkStatus: 'linked', students: [{ studentId: '1', guardianId: 'g1', firstName: 'Asha', lastName: 'Rai', currentGradeLevel: '10', relationship: 'mother', linkStatus: 'linked' }] },
        { key: 'k2', firstName: 'Dil', lastName: 'Rai', phone: '9841000099', contactMasked: false, linkStatus: 'missing', students: [{ studentId: '9', guardianId: 'g9', firstName: 'Other', lastName: 'Child', currentGradeLevel: '1', relationship: 'mother', linkStatus: 'missing' }] },
      ],
      hasMore: false,
      total: 2,
    })
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    await user.click(screen.getByRole('button', { name: 'Make lists' }))
    await user.click(screen.getByRole('button', { name: 'Make list' }))
    const region = screen.getByRole('region', { name: 'Guardian contacts' })
    await user.click(within(region).getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(download).toHaveBeenCalled())
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/guardians', { limit: 100 })
    expect(download.mock.calls[0][0].split('\n').slice(1)).toEqual(['Grade 2,Zz Costredesign,,,,,', 'Grade 10,Asha Rai,Dil Rai,Mother,9841000001,,', 'Grade 10,Asha Rai,Om Rai,Father,,,'])
    expect(within(region).getByText('1 guardian has no phone on record.')).toBeInTheDocument()
  })

  it('leaves phones out, and says so, when the directory masks them or cannot be read', async () => {
    archetype = 'GENERIC'
    apiGet.mockResolvedValueOnce({ items: [{ key: 'k1', firstName: 'Dil', lastName: 'Rai', phone: '*******001', contactMasked: true, linkStatus: 'linked', students: [{ studentId: '1', guardianId: 'g1', firstName: 'Asha', lastName: 'Rai', currentGradeLevel: '10', relationship: 'mother', linkStatus: 'linked' }] }], hasMore: false, total: 1 })
    apiGet.mockRejectedValueOnce(new Error('Network Error'))
    const user = userEvent.setup()
    render(<StudentReportsPage />)
    await user.click(screen.getByRole('button', { name: 'Make lists' }))
    await user.click(screen.getByRole('button', { name: 'Make list' }))
    const region = screen.getByRole('region', { name: 'Guardian contacts' })
    await user.click(within(region).getByRole('button', { name: 'Download' }))
    expect(await within(region).findByText("Your role can't see guardians' phones, so they are left out.")).toBeInTheDocument()
    expect(download.mock.calls[0][0]).not.toContain('*******001')
    await user.click(within(region).getByRole('button', { name: 'Download' }))
    expect(await within(region).findByText("Phones couldn't be read, so the list has names only. Try again.")).toBeInTheDocument()
    expect(download).toHaveBeenCalledTimes(2)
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
