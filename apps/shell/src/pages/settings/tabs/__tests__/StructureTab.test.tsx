/**
 * StructureTab (Settings → school → Structure), mocked at the apiGet/apiPatch/
 * apiDelete boundary: editing rooms and departments sends only what changed,
 * deletes confirm first, refusals read as role messages, and a role without
 * the write permissions sees no write actions.
 */
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { UserIdentity } from '@edforge/types'
import { ABACContext, type ABACContextValue } from '@edforge/abac'
import { initI18n } from '@edforge/i18n'

vi.mock('@/lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { toast } from 'sonner'
import { apiDelete, apiGet, apiPatch } from '@/lib/api'
import StructureTab from '../StructureTab'

const SCHOOL = 'school-hill'
const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
/** Writes ask the shell's generic 403 toast to stay quiet: the screen explains refusals itself. */
const quiet = { meta: { gracefulDegradation: true } }

const ADMIN: UserIdentity = { id: 'u-admin', email: 'admin@school.example', name: 'Admin', globalRole: 'TenantAdmin', tenantId: 't1', assignments: {} }
const TEACHER: UserIdentity = { id: 'u-teacher', email: 'teacher@school.example', name: 'Teacher', globalRole: 'StandardUser', tenantId: 't1', assignments: { [SCHOOL]: 'Teacher' } }

const ROOM = {
  locationId: 'loc-1', schoolId: SCHOOL, tenantId: 't1', roomNumber: '101', buildingName: 'Main', floorNumber: 1,
  capacity: 30, locationType: 'classroom', isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
const DEPT = { departmentId: 'dept-1', schoolId: SCHOOL, scope: 'school', code: 'SCI', name: 'Science', description: 'Labs' }

function refusal() {
  return Object.assign(new Error('Forbidden'), {
    response: { status: 403, data: { statusCode: 403, errorCode: 'FORBIDDEN', message: 'Forbidden resource' } },
  })
}

function serveReads({ roomsRefused = false } = {}) {
  mock(apiGet).mockImplementation((url: string) => {
    if (url === `/schools/${SCHOOL}/locations`) return roomsRefused ? Promise.reject(refusal()) : Promise.resolve({ items: [ROOM], hasMore: false })
    if (url === `/schools/${SCHOOL}/departments`) return Promise.resolve({ items: [DEPT], hasMore: false })
    return Promise.reject(new Error(`unexpected GET ${url}`))
  })
}

function renderTab(user: UserIdentity, server: Partial<ABACContextValue> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <ABACContext.Provider value={{ user, activeSchoolId: SCHOOL, ...server }}>
        <StructureTab schoolId={SCHOOL} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('StructureTab rooms', () => {
  it('edits a room and sends only the changed fields', async () => {
    serveReads()
    mock(apiPatch).mockResolvedValue({ ...ROOM, capacity: 40 })
    renderTab(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    const capacity = screen.getByPlaceholderText('e.g., 30')
    expect(capacity).toHaveValue(30)
    fireEvent.change(capacity, { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/locations/loc-1`, { capacity: 40 }, quiet))
    expect(toast.success).toHaveBeenCalledWith('Room updated')
  })

  it('confirms before deleting a room and says it cannot be undone', async () => {
    serveReads()
    mock(apiDelete).mockResolvedValue(undefined)
    renderTab(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Delete room 101' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/This can't be undone/)).toBeInTheDocument()
    expect(apiDelete).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/schools/${SCHOOL}/locations/loc-1`, quiet))
  })

  it('shows the refusal as a role message on a refused edit', async () => {
    serveReads()
    mock(apiPatch).mockRejectedValue(refusal())
    renderTab(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    fireEvent.change(screen.getByPlaceholderText('e.g., 30'), { target: { value: '41' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Your role can't make this change."))
  })

  it('says the room could not be saved when the server fails', async () => {
    serveReads()
    mock(apiPatch).mockRejectedValue(Object.assign(new Error('Request failed'), {
      response: { status: 500, data: { statusCode: 500, errorCode: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' } },
    }))
    renderTab(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit room 101' }))
    fireEvent.change(screen.getByPlaceholderText('e.g., 30'), { target: { value: '32' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn't save the room. Try again later."))
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeInTheDocument()
  })

  it('puts the room type under the room number, not beside it', async () => {
    serveReads()
    renderTab(ADMIN)

    const number = await screen.findByText('101')
    const badge = screen.getByText('Classroom')
    expect(number.parentElement).not.toContainElement(badge)
    expect(number.closest('div')?.parentElement).toContainElement(badge)
  })

  it('uses icons, not emoji, in the column headers', async () => {
    serveReads()
    const { container } = renderTab(ADMIN)

    await screen.findByText('101')
    expect(container.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
  })

  it('shows a role message, not an empty state, when the room list is refused', async () => {
    serveReads({ roomsRefused: true })
    renderTab(ADMIN)

    expect(await screen.findByText("Your role can't view this school's rooms.")).toBeInTheDocument()
    expect(screen.queryByText('No rooms configured')).not.toBeInTheDocument()
  })
})

describe('StructureTab departments', () => {
  it('edits a department name and keeps the code read-only', async () => {
    serveReads()
    mock(apiPatch).mockResolvedValue({ ...DEPT, name: 'Sciences' })
    renderTab(ADMIN)

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Science' }))
    expect(screen.getByDisplayValue('SCI')).toHaveAttribute('readonly')
    fireEvent.change(screen.getByDisplayValue('Science'), { target: { value: 'Sciences' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/schools/${SCHOOL}/departments/dept-1`, { name: 'Sciences' }, quiet))
    expect(toast.success).toHaveBeenCalledWith('Department updated')
  })
})

describe('StructureTab gating', () => {
  it('hides add, edit and delete from a role that can only view', async () => {
    serveReads()
    renderTab(TEACHER, { permissionsBySchool: { [SCHOOL]: ['scheduling:view'] } })

    expect(await screen.findByText('101')).toBeInTheDocument()
    expect(await screen.findByText('Science')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Room' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Department' })).not.toBeInTheDocument()
  })
})
