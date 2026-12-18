/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { SetupServerApi } from 'msw/node'
import { initI18n } from '@edforge/i18n'

const ROOT = '../../../../../../test-utils'
const { server } = (await import(/* @vite-ignore */ `${ROOT}/mocks/server`)) as { server: SetupServerApi }
const { academicsScenario } = (await import(/* @vite-ignore */ `${ROOT}/mocks/academics-scenarios`)) as {
  academicsScenario: (name: string) => Parameters<SetupServerApi['use']>
}
const { setPhone, setLandscapePhone, resetViewport } = (await import(/* @vite-ignore */ `${ROOT}/phone`)) as { setPhone: () => void; setLandscapePhone: () => void; resetViewport: () => void }

const SCHOOL = '00000001-0000-4000-8000-000000000001'
const TOKEN = `e30.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-review' }))}.sig`
const who = vi.hoisted(() => ({ view: true, create: true }))
const search = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@edforge/auth', () => ({ getIdToken: async () => TOKEN }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useSearch: () => search.value,
  useRouter: () => ({ buildLocation: ({ params }: { params?: { courseId?: string } }) => ({ publicHref: `/academics/curriculum/${params?.courseId ?? ''}` }) }),
}))
vi.mock('@edforge/abac', () => ({
  useResourcePermissions: () => ({ view: who.view, create: who.create, edit: who.create }),
}))
vi.mock('../../../stores/app.store', () => ({ useActiveSchoolId: () => SCHOOL }))
vi.mock('@edforge/config/school-context-channel', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getSchoolContext: () => ({ resolvedSettings: { timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian' } }),
  onSchoolChange: () => () => undefined,
}))
vi.mock('../../../components/school/curriculum/GradeMapTab', () => ({ GradeMapTab: () => <div>grade map</div> }))
vi.mock('../../../components/school/curriculum/StandardsTab', () => ({ StandardsTab: () => <div>standards</div> }))

import { CurriculumModule } from '../index'

function renderModule() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CurriculumModule />
    </QueryClientProvider>,
  )
}
const asked: string[] = []
const log = ({ request }: { request: Request }) => void asked.push(new URL(request.url).pathname)
const scenario = (state: string) => server.use(...academicsScenario(`academics-curriculum-courses:${state}`))
const grade = (name: RegExp) => screen.findByRole('region', { name })

describe('Curriculum (AC-14) over the review school', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })
  beforeEach(() => {
    Object.assign(who, { view: true, create: true })
    search.value = {}
    navigate.mockReset()
    asked.length = 0
    server.events.on('request:start', log)
  })
  afterEach(() => {
    server.events.removeListener('request:start', log)
    cleanup()
    resetViewport()
  })

  it('default: the facts line, then each grade with its classes and its courses led by the teacher', async () => {
    scenario('default')
    renderModule()
    const seven = await grade(/^Grade 7$/)
    expect(screen.getByRole('heading', { level: 1, name: 'Curriculum' })).toBeInTheDocument()
    expect(await screen.findByText(/without a teacher/)).toHaveTextContent('42 courses · 9 grades · 3 without a teacher')
    expect(within(seven).getByRole('heading', { level: 2 })).toHaveTextContent('Grade 7 · used by Grade 7 A and Grade 7 B')
    const english = within(seven).getByRole('link', { name: /English/ })
    expect(english).toHaveTextContent('ENG-701 · 5 periods a week · Gita Shah')
    expect(english).toHaveAttribute('href', expect.stringMatching(/^\/academics\/curriculum\/.+/))
    expect(within(seven).getByRole('link', { name: /Computer/ })).toHaveTextContent('CMP-701 · 2 periods a week · no teacher yet')
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add a course' }).length).toBeGreaterThan(0)
  })

  it('opens a course on a tap', async () => {
    scenario('default')
    renderModule()
    const seven = await grade(/^Grade 7$/)
    fireEvent.click(within(seven).getByRole('link', { name: /Mathematics/ }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/curriculum/$courseId' }))
  })

  it('searches names and codes, and says when nothing matches', async () => {
    scenario('default')
    renderModule()
    await grade(/^Grade 7$/)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search courses' }), { target: { value: 'cmp-8' } })
    expect(screen.getAllByRole('link', { name: /Computer/ })).toHaveLength(1)
    expect(screen.queryByRole('region', { name: /^Grade 7$/ })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search courses' }), { target: { value: 'zzz' } })
    expect(screen.getByRole('status')).toHaveTextContent(/courses/)
  })

  it('narrows to the grade band in the address', async () => {
    scenario('default')
    search.value = { band: 'lower' }
    renderModule()
    expect(await grade(/^Grade 6$/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^Grade 5$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Grades: Grades 6 to 8' })).toBeInTheDocument()
  })

  it('empty: the columns stay and the page offers to add a course', async () => {
    scenario('empty')
    renderModule()
    expect(await screen.findByText('No courses for 2083 yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Add a course' })).toHaveLength(1)
  })

  it('loading: the loading list and no courses', async () => {
    scenario('loading')
    renderModule()
    await waitFor(() => expect(document.querySelector('[data-list-state="loading"]')).not.toBeNull())
    expect(screen.queryByRole('link', { name: /English/ })).not.toBeInTheDocument()
  })

  it('error: says the courses could not load and offers Try again', async () => {
    scenario('error')
    renderModule()
    expect(await screen.findByText("Courses couldn't load")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('offline with nothing read: the error card, not a made-up list', async () => {
    scenario('offline')
    renderModule()
    expect(await screen.findByText("Courses couldn't load")).toBeInTheDocument()
  })

  it('offline after a read: the courses stay, under the offline line', async () => {
    scenario('default')
    renderModule()
    await grade(/^Grade 7$/)
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(await screen.findByText(/You're offline. Showing what was saved at/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Grade 7$/ })).toBeInTheDocument()
    online.mockRestore()
    act(() => void window.dispatchEvent(new Event('online')))
  })

  it('offline before anything was read: the error card, not an empty curriculum', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    onlineManager.setOnline(false)
    scenario('default')
    renderModule()
    expect(await screen.findByText("Courses couldn't load")).toBeInTheDocument()
    expect(screen.queryByText(/No courses/)).not.toBeInTheDocument()
    online.mockRestore()
    onlineManager.setOnline(true)
  })

  it('teacher and counselor: the same list, read-only', async () => {
    scenario('default')
    who.create = false
    renderModule()
    await grade(/^Grade 7$/)
    expect(screen.queryByRole('button', { name: 'Add a course' })).not.toBeInTheDocument()
  })

  it('no access: the lock, and nothing is read', async () => {
    scenario('default')
    who.view = false
    renderModule()
    expect(screen.getByText('Curriculum is for teaching staff')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Today/ })).toHaveAttribute('href', '/home')
    await new Promise((r) => setTimeout(r, 50))
    expect(asked.filter((p) => p.includes('/courses'))).toEqual([])
  })

  it('keeps the grade map and the standards as secondary views', async () => {
    scenario('default')
    search.value = { tab: 'grade-levels' }
    const view = renderModule()
    expect(screen.getByRole('heading', { level: 1, name: 'Grade map' })).toBeInTheDocument()
    expect(screen.getByText('grade map')).toBeInTheDocument()
    view.unmount()
    search.value = { tab: 'standards' }
    renderModule()
    expect(screen.getByText('standards')).toBeInTheDocument()
  })

  it.each([
    ['upright', () => setPhone()],
    ['on its side', () => setLandscapePhone()],
  ])('on a phone %s, the same grouped list (no separate phone screen)', async (_how, size) => {
    size()
    scenario('default')
    renderModule()
    const seven = await grade(/^Grade 7$/)
    expect(within(seven).getByRole('link', { name: /English/ })).toBeInTheDocument()
  })
})
