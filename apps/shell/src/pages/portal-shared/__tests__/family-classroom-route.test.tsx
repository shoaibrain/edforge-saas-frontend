/**
 * A parent reaches their child's class under Today (errata E-14 for AC-08):
 * /parent-portal/class/$sectionId loads Academics' family classroom, only for
 * a class of the active child's; /academics stays staff-only.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { ABACContext } from '@edforge/abac'

vi.setConfig({ testTimeout: 60_000 })

vi.mock('@edforge/academics/family', () => ({
  default: (p: { sectionId: string; persona: string; childId?: string; back: { label: string } }) => (
    <h1>
      Class {p.sectionId} for {p.persona} {p.childId}, back to {p.back.label}
    </h1>
  ),
}))
vi.mock('@edforge/academics/module', () => ({ default: () => <h1>Academics module</h1> }))
vi.mock('@edforge/i18n', async () => ({
  ...(await vi.importActual<object>('@edforge/i18n')),
  loadNamespaces: () => Promise.resolve(),
  useTranslation: () => ({ t: (k: string) => (k === 'phoneTabs.today' ? 'Today' : k), i18n: { language: 'en' } }),
}))
vi.mock('../../../components/layout/AccessFallback', () => ({ AccessFallback: () => <h1>Access Denied</h1> }))
vi.mock('../../../lib/shell-context', async () => ({
  ...(await vi.importActual<object>('../../../lib/shell-context')),
  useShell: () => ({ activeSchoolYear: { id: 'year-1' }, profileLoadFailed: false, retryProfileLoad: () => undefined }),
}))
const child = { studentId: 'student-aarav', schoolId: 'school-1', firstName: 'Aarav', lastName: 'Thapa', email: '' }
vi.mock('../../parent-portal/ParentPortalLayout', () => ({
  useParentPortal: () => ({ children: [child], activeChild: child, setActiveChildId: () => undefined }),
}))
const student = vi.hoisted(() => ({ id: 'student-sita' }))
vi.mock('../../student-portal/StudentPortalLayout', () => ({
  useStudentPortal: () => ({ studentId: student.id, studentProfile: {} }),
}))
const sections = vi.hoisted(() => ({ ids: ['section-7b'] }))
vi.mock('../../../hooks/useStudentSections', () => ({
  useStudentSections: () => ({ data: sections.ids.map((sectionId) => ({ sectionId })), isLoading: false }),
}))

import { useAppStore } from '../../../stores/app.store'
import { PORTAL_PLACES, placeOwning } from '../../../lib/persona-places'
import { AcademicsRemote } from '../../../router'
import { ParentClassroomPage, StudentClassroomPage } from '../FamilyClassroomPage'

const PARENT = { id: 'u-parent', globalRole: 'User', assignments: { 'school-1': 'Parent' }, schoolRoles: { 'school-1': ['Parent'] } }

function renderAt(url: string) {
  const root = createRootRoute({ component: Outlet })
  const routes = [
    createRoute({ getParentRoute: () => root, path: '/parent-portal', component: () => <h1>Parent Today</h1> }),
    createRoute({ getParentRoute: () => root, path: '/parent-portal/class/$sectionId', component: ParentClassroomPage }),
    createRoute({ getParentRoute: () => root, path: '/student-portal/class/$sectionId', component: StudentClassroomPage }),
    createRoute({ getParentRoute: () => root, path: '/academics/$', component: AcademicsRemote }),
  ]
  const router = createRouter({ routeTree: root.addChildren(routes), history: createMemoryHistory({ initialEntries: [url] }) })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ABACContext.Provider value={{ user: PARENT, activeSchoolId: 'school-1' } as never}>
        <RouterProvider router={router as never} />
      </ABACContext.Provider>
    </QueryClientProvider>,
  )
}

describe('family classroom under Today', () => {
  beforeEach(() => {
    sections.ids = ['section-7b']
    student.id = 'student-sita'
    useAppStore.setState({ activeSchoolId: 'school-1' })
  })

  it('a parent reaches their child\'s class under /parent-portal', async () => {
    renderAt('/parent-portal/class/section-7b')
    expect(await screen.findByRole('heading', { name: 'Class section-7b for parent student-aarav, back to Today' })).toBeInTheDocument()
  })

  it('a student\'s class reads as the student themself, never as whoever the register names first', async () => {
    renderAt('/student-portal/class/section-7b')
    expect(await screen.findByRole('heading', { name: 'Class section-7b for student student-sita, back to Today' })).toBeInTheDocument()
  })

  it('a student with no id is refused before the class loads', async () => {
    student.id = ''
    renderAt('/student-portal/class/section-7b')
    expect(await screen.findByRole('heading', { name: 'Access Denied' })).toBeInTheDocument()
  })

  it('a class that is not the child\'s is refused', async () => {
    sections.ids = ['section-8a']
    renderAt('/parent-portal/class/section-7b')
    expect(await screen.findByRole('heading', { name: 'Access Denied' })).toBeInTheDocument()
  })

  it('/academics still denies a parent', async () => {
    renderAt('/academics/classrooms/section-7b')
    expect(await screen.findByRole('heading', { name: 'Access Denied' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Academics module' })).toBeNull()
  })
  it('the class keeps Today lit for a parent and a student', () => {
    expect(placeOwning('/parent-portal/class/section-7b', PORTAL_PLACES.parent)?.id).toBe('home')
    expect(placeOwning('/student-portal/class/section-7b', PORTAL_PLACES.student)?.id).toBe('home')
  })
})
