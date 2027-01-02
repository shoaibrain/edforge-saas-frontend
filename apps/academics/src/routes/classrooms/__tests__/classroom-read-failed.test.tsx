/// <reference types="@testing-library/jest-dom" />
/** A classroom that couldn't be read says so; only the server's own 404 or 403 says there is no classroom. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import { ClassroomDetailPage } from '../$sectionId'

const read = vi.hoisted(() => ({ fail: undefined as unknown, section: undefined as unknown, stream: false }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ sectionId: '22222222-2222-2222-2222-222222222222' }),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))
vi.mock('@edforge/abac', async () => ({
  ...(await vi.importActual<object>('@edforge/abac')),
  useAcadFlag: () => false,
  usePermission: (action: string, resource: string) => action === 'view' && resource === 'scheduling',
  useResourcePermissions: () => ({ view: true, create: false, edit: false, delete: false }),
}))
vi.mock('@edforge/api-client/features', async (orig) => ({ ...(await orig<object>()), useFeature: () => read.stream }))
vi.mock('../../../components/school/classrooms/usePhoneClasses', () => ({ usePhoneClasses: () => ({ sections: [{ grade: '8', letter: 'B', classroomIds: ['22222222-2222-2222-2222-222222222222'] }] }) }))
vi.mock('../../../hooks/useSections', async (orig) => ({ ...(await orig<object>()), useAllSchoolSections: () => ({ sections: [] }) }))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../lib/api', () => ({
  api: {},
  apiGet: (path: string) => (read.section && !path.includes('/students') ? Promise.resolve(read.section) : Promise.reject(read.fail)),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClassroomDetailPage />
    </QueryClientProvider>,
  )

describe('a classroom that could not be read', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  afterEach(() => {
    onlineManager.setOnline(true)
    read.section = undefined
    read.stream = false
  })

  it('says the page did not load, and offers to try again, when the read fails', async () => {
    read.fail = new Error('network')
    show()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('Classroom not found')).toBeNull()
  })

  it('names the class that could not open, from the class list', async () => {
    read.stream = true
    read.fail = new Error('network')
    show()
    expect(await screen.findByRole('heading', { name: 'Grade 8 B couldn\'t open' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('says the same offline', async () => {
    onlineManager.setOnline(false)
    show()
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('Classroom not found')).toBeNull()
  })

  it('says there is no such classroom when the server says so', async () => {
    read.fail = { response: { status: 404, data: {} } }
    show()
    expect(await screen.findByText('Classroom not found')).toBeInTheDocument()
  })

  it("says no access on another teacher's class, with nothing to take or enter", async () => {
    read.section = { sectionId: '22222222-2222-2222-2222-222222222222', schoolId: 'school-1', sectionName: 'Grade 9 A', currentEnrollment: 0, isActive: true }
    read.fail = { response: { status: 403, data: {} } }
    show()
    expect(await screen.findByText('This class is for its teachers')).toBeInTheDocument()
    expect(screen.getByText('Your school admin can add you to Grade 9 A.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /attendance|marks/i })).toBeNull()
  })
})
