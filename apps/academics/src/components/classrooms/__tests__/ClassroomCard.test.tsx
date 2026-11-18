/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { ClassroomCard } from '../ClassroomCard'

const section = {
  sectionId: 'sec-1',
  schoolId: 'school-1',
  courseId: 'c-sci',
  courseName: 'Science 7',
  sectionNumber: '7A',
  primaryTeacherName: 'Bikash Thapa',
  maxEnrollment: 30,
  currentEnrollment: 20,
  isActive: true,
} as SectionResponseDto

describe('ClassroomCard', () => {
  it('offers Edit in its menu, and no Deactivate', async () => {
    const onEdit = vi.fn()
    const user = userEvent.setup()
    render(<ClassroomCard section={section} onNavigate={vi.fn()} onEdit={onEdit} />)
    await user.click(screen.getByRole('button', { name: /actions/i }))
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Edit'])
    expect(screen.queryByText(/activate/i)).toBeNull()
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledWith('sec-1')
  })

  it('has no menu for people who cannot edit', () => {
    render(<ClassroomCard section={section} onNavigate={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /actions/i })).toBeNull()
  })
})
