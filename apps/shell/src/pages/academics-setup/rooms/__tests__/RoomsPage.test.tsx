/**
 * Rooms (/academics/setup/rooms, SET-B9), mocked at the service boundary: rooms
 * by building and floor with the class in each shift, the free filter, the
 * inspector's edit, the phone dock, and the tier-2 delete that moves every class
 * before deleting the room (the server's delete does not check sections — V-1).
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { LocationResponseDto } from '@aibrains/shared-types'
import { initI18n } from '@edforge/i18n'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as SectionRooms from '@/services/section-rooms.service'
import type * as LocationService from '@/services/location.service'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'

const perms = vi.hoisted(() => ({ granted: new Set<string>() }))
const route = vi.hoisted(() => ({ navigate: vi.fn(), manage: true as boolean | undefined }))
const svc = vi.hoisted(() => ({
  rooms: [] as LocationResponseDto[],
  calls: [] as string[],
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  move: vi.fn(),
  classesFail: false,
}))

vi.mock('@edforge/abac', () => ({
  usePermission: (action: string, resource: string) => perms.granted.has(`${action}:${resource}`),
  usePermissionCheck: () => (ctx: { action: string; resource: string }) => perms.granted.has(`${ctx.action}:${ctx.resource}`),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => route.navigate,
  useSearch: () => ({ manage: route.manage }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@/lib/shell-context', () => ({
  useActiveSchool: () => ({ activeSchoolId: 'school-hill', activeSchool: { name: 'Hill School' } }),
  useSettings: () => ({ timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/services/home.service', () => ({
  getCurrentAcademicYear: () => Promise.resolve({ yearId: 'y-1', name: '2026-27', startDate: '2026-04-14', endDate: '2027-04-13', status: 'active' }),
}))
vi.mock('@/lib/school/course-grades', () => ({
  getCourseGrades: () => Promise.resolve([
    { courseId: 'c-1', gradeLevels: ['1'] },
    { courseId: 'c-2', gradeLevels: ['2'] },
  ]),
}))
vi.mock('@/lib/scheduling/shifts', () => {
  const morning = { bellScheduleId: 'b-m', name: 'Morning shift', start: '06:00', end: '09:30', tone: 'morning' as const, isDefault: false }
  const day = { bellScheduleId: 'b-d', name: 'Day shift', start: '10:00', end: '16:00', tone: 'day' as const, isDefault: true }
  return {
    useShiftsByGrade: () => ({
      data: { shifts: [morning, day], byGrade: new Map([['1', morning], ['2', day]]), rest: null },
      isLoading: false,
      isError: false,
    }),
  }
})
vi.mock('@/services/section-rooms.service', async (importOriginal) => ({
  ...(await importOriginal<typeof SectionRooms>()),
  getYearSections: () =>
    svc.classesFail ? Promise.reject(new Error('down')) : Promise.resolve([
      { sectionId: 's-1a', sectionName: 'Class 1 A', courseId: 'c-1', locationId: 'r-101', isActive: true },
      { sectionId: 's-2a', sectionName: 'Class 2 A', courseId: 'c-2', locationId: 'r-101', isActive: true },
      { sectionId: 's-1b', sectionName: 'Class 1 B', courseId: 'c-1', isActive: true },
    ]),
  moveSectionToLocation: (...args: [string, string, string]) => {
    svc.calls.push(`move:${args[1]}:${args[2]}`)
    return svc.move(...args)
  },
}))
vi.mock('@/services/location.service', async (importOriginal) => ({
  ...(await importOriginal<typeof LocationService>()),
  deleteLocation: (...args: [string, string]) => {
    svc.calls.push(`delete:${args[1]}`)
    return svc.remove(...args)
  },
}))
vi.mock('@/hooks/useLocations', () => ({
  locationKeys: { list: (schoolId: string) => ['locations', 'list', schoolId] },
  useLocations: () => ({
    data: { items: svc.rooms, total: svc.rooms.length },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCreateLocation: () => ({ mutate: svc.create, isPending: false, reset: vi.fn() }),
  useUpdateLocation: () => ({ mutate: svc.update, isPending: false, reset: vi.fn() }),
}))

import RoomsPage from '../index'

const room = (locationId: string, roomNumber: string, buildingName?: string, floorNumber?: number): LocationResponseDto =>
  ({
    locationId,
    schoolId: 'school-hill',
    tenantId: 'tenant',
    roomNumber,
    buildingName,
    floorNumber,
    capacity: 30,
    locationType: 'classroom',
    isActive: true,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
  }) as LocationResponseDto

const ROOMS = [room('r-101', '101', 'Main', 1), room('r-102', '102', 'Main', 2), room('r-b1', 'B-1')]

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <RoomsPage />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  vi.clearAllMocks()
  svc.calls = []
  svc.rooms = ROOMS
  svc.classesFail = false
  svc.remove.mockResolvedValue(undefined)
  svc.move.mockResolvedValue(undefined)
  svc.create.mockResolvedValue({})
  svc.update.mockResolvedValue({})
  perms.granted = new Set(['view:scheduling', 'create:scheduling', 'edit:scheduling', 'delete:scheduling'])
  setDesktop({ width: 1440, height: 900 })
})

afterEach(() => resetViewport())

describe('desktop (DeskRooms)', () => {
  it('offers no add or delete when the classes could not be read', async () => {
    svc.classesFail = true
    renderPage()
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /add/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete|remove/i })).not.toBeInTheDocument()
  })

  it('does not treat classes still waiting for a connection as none', async () => {
    onlineManager.setOnline(false)
    renderPage()
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete|remove/i })).not.toBeInTheDocument()
    onlineManager.setOnline(true)
  })

  it('lists rooms by building and floor with each shift class, and the classes with no room', async () => {
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Main', level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Floor 1' })).toBeInTheDocument()
    const first = screen.getByRole('button', { name: 'Room 101, Classroom' })
    expect(within(first).getByText('Class 1 A')).toBeInTheDocument()
    expect(within(first).getByText('Class 2 A')).toBeInTheDocument()
    expect(within(screen.getByRole('button', { name: 'Room 102, Classroom' })).getAllByText('Free').length).toBeGreaterThan(0)
    expect(screen.getByText('1 class has no room')).toBeInTheDocument()
    expect(screen.getByText('Class 1 B')).toBeInTheDocument()
  })

  it('filters rooms free in the morning', async () => {
    renderPage()
    await screen.findByRole('button', { name: 'Room 101, Classroom' })
    fireEvent.click(screen.getByRole('radio', { name: 'Free in the morning' }))
    expect(screen.queryByRole('button', { name: 'Room 101, Classroom' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Room 102, Classroom' })).toBeInTheDocument()
  })

  it('reads only, without add or delete, for someone who may not change scheduling', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/A principal or an organization admin can change them/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add room' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete room 101' })).not.toBeInTheDocument()
  })

  it('does not ask someone who cannot add rooms to add them', async () => {
    perms.granted = new Set(['view:scheduling'])
    svc.rooms = []
    renderPage()
    expect(await screen.findByText("Rooms show here once they're added.")).toBeInTheDocument()
    expect(screen.queryByText(/Add the rooms/)).not.toBeInTheDocument()
  })

  it('edits a room and sends only the changed field', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Room 101, Classroom' }))
    const sheet = await screen.findByRole('dialog')
    fireEvent.change(within(sheet).getByLabelText(/^Floor/), { target: { value: '3' } })
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save room' }))
    await waitFor(() => expect(svc.update).toHaveBeenCalledWith({ locationId: 'r-101', data: { floorNumber: 3 } }, expect.anything()))
  })
})

describe('delete (tier 2, move-then-delete)', () => {
  it('moves every class to the chosen room before deleting, because the server does not check sections', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete room 101' }))
    const sheet = await screen.findByRole('alertdialog')
    expect(within(sheet).getByText('2 classes meet here. Choose the room they move to.')).toBeInTheDocument()
    expect(within(sheet).getByLabelText('Move to')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Move and delete' }))
    await waitFor(() => expect(svc.remove).toHaveBeenCalledWith('school-hill', 'r-101', expect.anything()))
    expect(svc.calls).toEqual(['move:s-1a:r-102', 'move:s-2a:r-102', 'delete:r-101'])
  })

  it('leaves the room in place when a class cannot move', async () => {
    svc.move.mockRejectedValue(Object.assign(new Error('nope'), { response: { status: 409, data: { message: 'refused' } } }))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete room 101' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Move and delete' }))
    await waitFor(() => expect(svc.calls).toEqual(['move:s-1a:r-102']))
    expect(svc.remove).not.toHaveBeenCalled()
  })

  it('deletes a room with no classes without needing another room', async () => {
    svc.rooms = [ROOMS[2]!]
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete room B-1' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete room' }))
    await waitFor(() => expect(svc.calls).toEqual(['delete:r-b1']))
  })

  it('deletes a room with no classes without moving', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete room 102' }))
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete room' }))
    await waitFor(() => expect(svc.calls).toEqual(['delete:r-102']))
  })
})

describe('phone (PhoneRooms)', () => {
  beforeEach(() => setPhone())

  it('shows the rooms with the add action on the dock and no setup step bar', async () => {
    renderPage()
    expect(await screen.findByRole('button', { name: /Room 101/ })).toHaveTextContent('Class 1 A')
    expect(screen.queryByRole('navigation', { name: 'Setup steps' })).not.toBeInTheDocument()
    const chrome = getPhoneChrome()
    expect(chrome).toMatchObject({ chrome: 'pushed', title: 'Rooms', primaryAction: { label: 'Add room' } })
    act(() => chrome!.primaryAction!.onPress())
    expect(await screen.findByRole('dialog')).toHaveTextContent('Add a room')
  })
})

describe('settings page (drawn)', () => {
  beforeEach(() => {
    route.manage = undefined
    route.navigate.mockClear()
  })
  afterEach(() => {
    route.manage = true
  })

  it('counts classrooms by floor, each row opening the editor', async () => {
    renderPage()
    const first = await screen.findByRole('button', { name: /First floor/ })
    expect(first).toHaveTextContent('101')
    fireEvent.click(first)
    expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/rooms', search: { manage: true } })
    expect(screen.getByRole('button', { name: /Second floor/ })).toHaveTextContent('102')
    expect(screen.getByRole('button', { name: /Other classrooms/ })).toHaveTextContent('B-1')
    fireEvent.click(screen.getByRole('button', { name: 'Add a room' }))
    expect(route.navigate).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: 'Add room' })).not.toBeInTheDocument()
    expect(screen.queryByText(/A principal or an organization admin can change them/)).not.toBeInTheDocument()
  })

  it('offers the first room to someone who can add it', async () => {
    svc.rooms = []
    renderPage()
    expect(await screen.findByRole('button', { name: 'Add a room' })).toBeInTheDocument()
  })

  it('opens the editor for someone who may change rooms but not add them', async () => {
    perms.granted = new Set(['view:scheduling', 'edit:scheduling'])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /First floor/ }))
    expect(route.navigate).toHaveBeenCalledWith({ to: '/academics/setup/rooms', search: { manage: true } })
    expect(screen.queryByRole('button', { name: 'Add a room' })).not.toBeInTheDocument()
  })

  it('reads only for someone who cannot change rooms', async () => {
    perms.granted = new Set(['view:scheduling'])
    renderPage()
    expect(await screen.findByText(/A principal or an organization admin can change them/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /floor|Add a room/ })).not.toBeInTheDocument()
  })
})
