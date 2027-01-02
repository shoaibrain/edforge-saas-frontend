/**
 * Design review (Academics, personas): roles without the create or edit
 * permission opened Import students, Add course, Edit course and Edit
 * classroom by URL and got the whole form, failing only on save. Each page now
 * says why instead.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { ReactNode } from 'react'
import { initI18n } from '@edforge/i18n'

const h = vi.hoisted(() => ({ perms: { view: true, create: false, edit: false, delete: false, manage: false } }))

vi.mock('../../hooks/useTermLine', () => ({ useTermLine: () => 'Winter term' }))
vi.mock('@edforge/abac', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useResourcePermissions: () => h.perms,
  useAcadFlag: () => false,
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Link: ({ children, to }: { children: ReactNode; to?: string }) => <a href={to ?? '/students'}>{children}</a>,
  useNavigate: () => vi.fn(),
}))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 's-1' }))

import { ClassroomFormPage } from '../classrooms/classroom-page/ClassroomFormPage'
import { CourseFormPage } from '../curriculum/course-page/CourseFormPage'
import { ImportStudentsPage } from '../school/students/ImportStudentsPage'

afterEach(cleanup)

describe('read-only roles see why, not a form', () => {
  it('Edit classroom', () => {
    render(<ClassroomFormPage mode="edit" section={{ sectionId: 'sec-1', sectionName: 'Grade 9 A' } as never} />)
    // An edit page keeps its edit title, never "Add classroom", and has one way back.
    expect(screen.getByRole('heading', { name: 'Edit Grade 9 A' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to classroom/i })).toHaveAttribute('href', '/academics/classrooms/sec-1')
    expect(screen.getByText(/can't change it/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument()
  })

  it('Add course', () => {
    render(<CourseFormPage mode="create" />)
    expect(screen.getByRole('heading', { name: 'Add course' })).toBeInTheDocument()
    expect(screen.getByText(/can't add or change courses/)).toBeInTheDocument()
  })

  it('Edit course', () => {
    render(<CourseFormPage mode="edit" course={{ courseId: 'c-1', courseName: 'Mathematics' } as never} />)
    expect(screen.getByRole('heading', { name: 'Edit Mathematics' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add course' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to course/i })).toHaveAttribute('href', '/academics/curriculum/c-1')
    expect(screen.getByText(/can't add or change courses/)).toBeInTheDocument()
  })

  it('an unnamed record still reads as an edit page', () => {
    render(<CourseFormPage mode="edit" course={{ courseId: 'c-2', courseName: '' } as never} />)
    expect(screen.getByRole('heading', { name: 'Edit course' })).toBeInTheDocument()
    cleanup()
    render(<ClassroomFormPage mode="edit" section={{ sectionId: 'sec-2' } as never} />)
    expect(screen.getByRole('heading', { name: 'Edit classroom' })).toBeInTheDocument()
  })

  it('Import students', async () => {
    await initI18n().changeLanguage('en')
    render(<ImportStudentsPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Import students' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Only the principal or school admin imports students' })).toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: /choose/i })).not.toBeInTheDocument()
  })
})
