import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ student: undefined as string | undefined, rows: [] as object[], asked: [] as unknown[] }))
const navigate = vi.hoisted(() => vi.fn())
const docked = vi.hoisted(() => ({ place: null as { jobs?: Record<string, unknown> } | null }))

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: 'c1' }),
  useSearch: () => ({}),
  useNavigate: () => navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock('@tanstack/react-query', async (orig) => ({
  ...(await orig<object>()),
  useQueryClient: () => ({ refetchQueries: vi.fn() }),
  useQueries: ({ combine }: { combine: (r: object[]) => unknown }) =>
    combine([{ data: [{ sectionId: 'c1', sectionName: 'Grade 8 B', courseName: 'Homeroom', teacherName: 'Claire Greene' }], isLoading: false, isError: false, refetch: vi.fn() }]),
}))
vi.mock('@edforge/academics/class-stream', () => ({ ClassStream: () => null }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: (p: unknown) => { docked.place = p as typeof docked.place } }))
vi.mock('@edforge/api-client/features', () => ({ featureSwitchesQuery: () => ({ queryKey: ['switches'] }), useFeatureSwitches: () => ({ status: 'ready', isOn: () => true }) }))
vi.mock('@edforge/api-client/hooks', () => ({
  useRecipients: (_s: string, o: { canRead?: boolean }) => {
    state.asked.push(o)
    return { rows: o.canRead ? state.rows : [] }
  },
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/ui', async (orig) => ({ ...(await orig<object>()), useIsPhone: () => false, useConversationDevice: () => 'desktop', useOnlineStatus: () => true }))
vi.mock('../../../hooks/useParentChildren', () => ({ useParentChildren: () => ({ children: [{ studentId: 'k1', firstName: 'Ethan' }], isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../hooks/useStudentIdentity', () => ({ useStudentIdentity: () => ({ studentId: state.student, isLoading: false, error: null, refetch: vi.fn() }) }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({ activeSchoolYear: { id: 'y1' } }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ activeSchoolId: 'sc' }) }))
vi.mock('../StudentHomework', () => ({ StudentHomework: () => null }))

import FamilyClassroomPage from '../FamilyClassroomPage'

const teacher = (studentId: string) => ({ party: { kind: 'staff', id: 't9' }, kind: 'staff', name: 'Claire Greene', about: { studentId, name: 'Ethan Carter' } })
const button = () => screen.queryAllByRole('button', { name: 'classroom.message' })[0] ?? null

beforeEach(() => {
  cleanup()
  state.student = undefined
  state.rows = [teacher('k1')]
  state.asked.length = 0
  navigate.mockClear()
})

describe('a family classroom', () => {
  it('lets a parent write to the teacher the server lists for their child', () => {
    render(<FamilyClassroomPage />)
    fireEvent.click(button()!)
    expect(docked.place?.jobs).toHaveProperty('Message {name}')
    expect(navigate).toHaveBeenCalledWith({ to: '/messages', search: { view: 'teachers', to: 't9', about: 'k1' } })
  })

  it('offers nothing for a teacher listed only for another child', () => {
    state.rows = [teacher('k2')]
    render(<FamilyClassroomPage />)
    expect(button()).toBeNull()
  })

  it('offers a student no way to start a conversation', () => {
    state.student = 'k1'
    render(<FamilyClassroomPage />)
    expect(button()).toBeNull()
    expect(state.asked).not.toContainEqual(expect.objectContaining({ canRead: true }))
  })
})
