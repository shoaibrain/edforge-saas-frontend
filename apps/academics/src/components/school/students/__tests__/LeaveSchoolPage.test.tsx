/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LeaveSchoolPage } from '../LeaveSchoolPage'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const ID = '33333333-3333-3333-3333-333333333333'
const rights = { edit: true }

// NoAccess links out through the router, which this test does not mount.
vi.mock('../../../common/ScreenNoAccess', () => ({ ScreenNoAccess: ({ screen }: { screen: string }) => <p>{`refused: ${screen}`}</p> }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => rights }))
vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ studentId: ID }), useNavigate: () => vi.fn() }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useFramePage: () => {} }))
vi.mock('@edforge/config/school-context-channel', () => ({ getSchoolContext: () => ({ resolvedSettings: { calendarSystem: 'gregorian' } }) }))
vi.mock('@edforge/date-utils', async () => ({ ...(await vi.importActual<object>('@edforge/date-utils')), useSchoolToday: () => '2027-02-10' }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('../../../../hooks/useSchool', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y1' }, isLoading: false, isError: false }) }))
const student = { studentId: ID, fullName: 'Preston Sullivan', firstName: 'Preston', lastName: 'Sullivan', status: 'active', currentGradeLevel: '9', studentNumber: '2025-0057' }
const record = { data: student as object, isError: false }
vi.mock('../../../../hooks/useStudents', () => ({ useStudentAtSchool: () => record }))

const apiPost = vi.fn()
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: (...a: unknown[]) => apiPost(...a), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><LeaveSchoolPage /></QueryClientProvider>)
const commit = () => screen.getByRole('button', { name: /Mark Preston as left|Try again/ })

beforeEach(() => {
  apiPost.mockReset()
  record.data = student
  rights.edit = true
})

describe('LeaveSchoolPage', () => {
  it('waits for a reason, then records the last day and exit type', async () => {
    apiPost.mockResolvedValue({})
    show()
    expect(commit()).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /^Yesterday/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Family moving away' }))
    await userEvent.click(commit())
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(`/academics/schools/${SCHOOL}/years/y1/students/${ID}/withdraw`, {
        withdrawalDate: '2027-02-09', reason: 'Family moving away', exitWithdrawTypeDescriptor: 'Migrated',
      }),
    )
    expect(await screen.findByRole('heading', { name: /^Preston Sullivan left on/ })).toBeInTheDocument()
  })

  it('says why a save was refused and offers to try again', async () => {
    apiPost.mockRejectedValue(Object.assign(new Error('no'), { response: { status: 400, data: {} } }))
    show()
    await userEvent.click(screen.getByRole('button', { name: 'Other' }))
    await userEvent.click(commit())
    expect(await screen.findByRole('alert')).toHaveTextContent("The last day can't be before the student joined.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
  })

  it('has nothing to commit for a student who already left', () => {
    record.data = { ...student, status: 'withdrawn' }
    show()
    expect(screen.getByRole('heading', { name: "This student isn't here any more" })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark Preston/ })).not.toBeInTheDocument()
  })

  it('refuses a role that cannot edit enrollment', () => {
    rights.edit = false
    show()
    expect(screen.getByText('refused: leave')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Mark/ })).not.toBeInTheDocument()
  })
})
