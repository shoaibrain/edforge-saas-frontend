/// <reference types="@testing-library/jest-dom" />
/**
 * Change section (QA #1269 follow-ups): a student whose classrooms sit in two
 * sections is shown as split, not as "in" the larger one, and may be gathered
 * into either; a subject already in the chosen section is not counted among
 * the classes that cannot move.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { initI18n } from '@edforge/i18n'
import type { StudentProfileResponseDto } from '@aibrains/shared-types'
import { ChangeSectionModal } from '../ChangeSectionModal'

type Room = { sectionId: string; courseId: string; courseName: string; sectionNumber: string; sectionName: string; gradeLevel: string; isActive: boolean }
const room = (sectionId: string, courseId: string, courseName: string, letter: string): Room => ({
  sectionId, courseId, courseName, sectionNumber: letter, sectionName: `Class 5 ${letter}`, gradeLevel: '5', isActive: true,
})

let sections: Room[] = []
let mine: string[] = []

vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useSections', () => ({
  sectionKeys: { all: ['sections'] },
  useAllSchoolSections: () => ({ isLoading: false, sections }),
  useStudentSections: () => ({ isLoading: false, data: mine.map((sectionId) => ({ sectionId })) }),
  useMoveSectionStudent: () => ({ mutateAsync: vi.fn() }),
}))

const student = {
  studentId: 'st-1',
  fullName: 'Aarav Sharma',
  currentEnrollment: { academicYearId: 'ay-1' },
} as unknown as StudentProfileResponseDto

function show() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChangeSectionModal open onClose={() => {}} student={student} />
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

beforeEach(() => {
  sections = [
    room('eng-a', 'eng', 'English', 'A'), room('eng-b', 'eng', 'English', 'B'),
    room('math-a', 'math', 'Maths', 'A'), room('math-b', 'math', 'Maths', 'B'),
    room('sci-a', 'sci', 'Science', 'A'),
  ]
})

describe('ChangeSectionModal', () => {
  it('shows a split student as split, and offers their main section too', async () => {
    mine = ['eng-b', 'math-a', 'sci-a']
    show()
    expect(screen.getByText(/Split across sections A, B/)).toBeInTheDocument()
    expect(screen.queryByText(/Now in section/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Move to section/ }))
    expect(screen.getByRole('option', { name: 'A' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'B' })).toBeInTheDocument()
  })

  it('does not count a subject already in the section as one that cannot move', async () => {
    mine = ['eng-b', 'math-a', 'sci-a']
    show()
    await userEvent.click(screen.getByRole('button', { name: /Move to section/ }))
    await userEvent.click(screen.getByRole('option', { name: 'B' }))
    // English is already in B, Maths moves, Science has no B: 1 of the 2 that need a move.
    expect(screen.getByRole('status')).toHaveTextContent('Only 1 of 2 classes can move')
    expect(screen.getByRole('button', { name: 'Move 1 of 2 classes' })).toBeInTheDocument()
  })

  it('names the one section of a student who is not split', () => {
    mine = ['eng-a', 'math-a']
    show()
    expect(screen.getByText('Now in section A')).toBeInTheDocument()
  })
})
