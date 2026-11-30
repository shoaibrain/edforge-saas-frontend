/**
 * Rooms and departments page (/academics/setup/rooms), mocked at the
 * apiGet/apiPatch/apiDelete boundary: it lists the header school's rooms and
 * departments, an edit sends only what changed, deletes confirm first,
 * refusals read as role messages, server text is never shown, and a role
 * without the write permissions sees no write actions.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { initSchoolPagesI18n } from '@/pages/settings/school/__tests__/school-pages-i18n'

vi.mock('@/lib/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const SCHOOL = 'school-hill'
vi.mock('@/lib/shell-context', () => ({ useActiveSchool: () => ({ activeSchoolId: 'school-hill' }) }))
const auth = { user: null as UserIdentity | null }
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (select: (s: typeof auth) => unknown) => select(auth) }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch } from '@/lib/api'
import SchoolRoomsPage from '../rooms'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
/** Writes ask the shell's generic 403 toast to stay quiet: the page explains refusals itself. */
const quiet = { meta: { gracefulDegradation: true } }

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }
const PRINCIPAL: UserIdentity = { id: 'u-principal', email: 'principal@school.example', name: 'Principal', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Principal' } }
const TEACHER: UserIdentity = { id: 'u-teacher', email: 'teacher@school.example', name: 'Teacher', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Teacher' } }

const ROOM = {
  locationId: 'loc-1', schoolId: SCHOOL, tenantId: 't1', roomNumber: '101', buildingName: 'Main', floorNumber: 1,
  capacity: 30, locationType: 'classroom', isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
const DEPT = { departmentId: 'dept-1', schoolId: SCHOOL, scope: 'school', code: 'SCI', name: 'Science', description: 'Labs' }

function failure(status: number, message: string) {
  return Object.assign(new Error(message), { response: { status, data: { statusCode: status, message } } })
}

function serveReads({ roomsRefused = false } = {}) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === `/schools/${SCHOOL}`) return Promise.resolve({ schoolId: SCHOOL, schoolName: 'Hill School' })
    if (url === `/schools/${SCHOOL}/locations`) return roomsRefused ? Promise.reject(failure(403, 'Forbidden resource')) : Promise.resolve({ items: [ROOM], hasMore: false })
    if (url === `/schools/${SCHOOL}/departments`) return Promise.resolve({ items: [DEPT], hasMore: false })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderPage(user: UserIdentity, server: Partial<ABACContextValue> = {}) {
  auth.user = user
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, ...server }}>
        <SchoolRoomsPage />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initSchoolPagesI18n()
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Rooms and departments page', () => {
  it("lists the active school's rooms and departments in cards, with icons, not emoji", async () => {
    serveReads()
    const { container } = renderPage(ADMIN)

    const rooms = await screen.findByRole('region', { name: 'Rooms & Locations' })
    expect(await within(rooms).findByText('101')).toBeInTheDocument()
    expect(within(rooms).getByText('Classroom')).toBeInTheDocument()
    expect(within(rooms).getByText('Main · 30 seats')).toBeInTheDocument()
    const departments = screen.getByRole('region', { name: 'Departments' })
    expect(await within(departments).findByText('Science')).toBeInTheDocument()
    expect(within(departments).getByText('SCI')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(apiGet).toHaveBeenCalledWith(`/schools/${SCHOOL}/locations`)
  })

  it('edits a room and sends only the changed fields', async () => {
    serveReads()
    mock(apiPatch).mockResolvedValue({ ...ROOM, capacity: 40 })
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    const capacity = screen.getByPlaceholderText('e.g., 30')
    expect(capacity).toHaveValue(30)
    fireEvent.change(capacity, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/locations/loc-1`, { capacity: 40 }, quiet))
    expect(toast.success).toHaveBeenCalledWith('Room updated')
  })

  it('confirms before deleting a room', async () => {
    serveReads()
    mock(apiDelete).mockResolvedValue(undefined)
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete room 101' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/This can't be undone/)).toBeInTheDocument()
    expect(apiDelete).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/locations/loc-1`, quiet))
  })

  it('shows a refused edit as a role message', async () => {
    serveReads()
    mock(apiPatch).mockRejectedValue(failure(403, 'Forbidden resource'))
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    fireEvent.change(screen.getByPlaceholderText('e.g., 30'), { target: { value: '41' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your role can't make this change."))
  })

  it('says the room could not be saved when the server fails', async () => {
    serveReads()
    mock(apiPatch).mockRejectedValue(failure(500, 'An unexpected error occurred'))
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    fireEvent.change(screen.getByPlaceholderText('e.g., 30'), { target: { value: '32' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the room. Try again later."))
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument()
  })

  it('never shows the server text for a rejected edit', async () => {
    serveReads()
    mock(apiPatch).mockRejectedValue(failure(400, 'roomNumber must be unique per schoolId'))
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    fireEvent.change(screen.getByPlaceholderText('e.g., 30'), { target: { value: '33' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("That change wasn't accepted. Check the values and try again."))
  })

  it('shows a role message, not an empty state, when the room list is refused', async () => {
    serveReads({ roomsRefused: true })
    renderPage(ADMIN)

    expect(await screen.findByText("Your role can't view this school's rooms.")).toBeInTheDocument()
    expect(screen.queryByText('No rooms configured')).not.toBeInTheDocument()
  })

  it('edits a department name, keeps the code read-only and sends only the name', async () => {
    serveReads()
    mock(apiPatch).mockResolvedValue({ ...DEPT, name: 'Sciences' })
    renderPage(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Science' }))
    expect(screen.getByDisplayValue('SCI')).toHaveAttribute('readonly')
    fireEvent.change(screen.getByDisplayValue('Science'), { target: { value: 'Sciences' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/departments/dept-1`, { name: 'Sciences' }, quiet))
    expect(toast.success).toHaveBeenCalledWith('Department updated')
  })

  it('hides room add, edit and delete from a principal the server lets only view scheduling', async () => {
    serveReads()
    renderPage(PRINCIPAL, { permissionsBySchool: { [SCHOOL]: ['scheduling:view'] } })

    expect(await screen.findByText('101')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Room' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit room 101' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete room 101' })).not.toBeInTheDocument()
  })

  it('gives a teacher the no-access state and reads nothing', async () => {
    serveReads()
    renderPage(TEACHER)
    expect(await screen.findByText(/You don't have access to this school's settings/)).toBeInTheDocument()
    expect(screen.queryByText('101')).not.toBeInTheDocument()
  })
})
