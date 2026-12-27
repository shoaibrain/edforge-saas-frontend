/// <reference types="@testing-library/jest-dom" />
/** Add a section (design v2 `classes/add-section`): what it opens with, what it sends and what it says afterwards. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { gradeSections } from '../../../../../lib/grade-sections'
import { AddSectionPage } from '../AddSectionPage'

const who = vi.hoisted(() => ({ adds: true, elenaTeaches: false }))
const addClass = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../../../../../lib/api', async (orig) => ({ ...(await orig<object>()), apiPost: (_path: string, body: unknown) => addClass(body) }))
vi.mock('../../../../../hooks/useStaff', async (orig) => ({
  ...(await orig<object>()),
  useSchoolStaff: () => ({ data: { items: [{ staffId: 't1', firstName: 'Elena', lastSurname: 'Cooper' }, { staffId: 't2', firstName: 'Abby', lastSurname: 'Kent' }] }, isLoading: false, isError: false }),
}))
vi.mock('../../../../../hooks/useScheduleResources', () => ({ useSchoolLocations: () => ({ data: { items: [] } }) }))

const rows = ['A', 'B'].map((letter) => ({ id: `s7${letter}`, title: `7 ${letter}`, subject: 'Math', identifier: `7 ${letter}`, grade: '7', teacher: '', teacherId: letter === 'A' ? 't9' : '', students: 17, recorded: null, meetsToday: true, due: true, register: true, mine: false, capacity: 20, room: null }))
vi.mock('../../useClasses', () => ({
  useClasses: () => ({
    adds: who.adds,
    rows: [],
    data: { schoolId: 'school-1', yearId: 'year-1', yearLabel: '2026–27', loading: false, error: false, retry: vi.fn(), rows: who.elenaTeaches ? [...rows, { ...rows[1]!, id: 'sci6', grade: '6', subject: 'Science', teacherId: 't1' }, { ...rows[1]!, id: 'readk', grade: 'K', subject: 'Reading', teacherId: 't2' }] : rows, sections: gradeSections(rows, Number) },
    num: String,
    digits: (s: string) => s,
  }),
}))

const page = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AddSectionPage />
    </QueryClientProvider>,
  )
const commit = () => screen.getByRole('button', { name: /Add 7 C|Try again/ })

beforeAll(async () => {
  await initI18n()
})
beforeEach(() => {
  who.adds = true
  who.elenaTeaches = false
  addClass.mockReset()
  navigate.mockReset()
})

describe('Add a section', () => {
  it('opens on the next free letter with the seats of the class it copies', () => {
    page()
    expect(screen.getByRole('textbox', { name: /Section/ })).toHaveValue('C')
    expect(screen.getByRole('textbox', { name: /Seats/ })).toHaveValue('20')
    expect(screen.getByText('The same as 7 B')).toBeInTheDocument()
    expect(screen.getByText(/7 C starts with no students/)).toBeInTheDocument()
  })

  it('will not add a letter the grade already has, and names the next free one', () => {
    page()
    fireEvent.change(screen.getByRole('textbox', { name: /Section/ }), { target: { value: 'b' } })
    expect(screen.getByText(/Grade 7 already has a 7 B\. The next free letter is C\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a section' })).toBeDisabled()
  })

  it('adds the class in one save and says what happens next', async () => {
    addClass.mockResolvedValue({ gradeLevel: '7', sectionLetter: 'C', registerSectionId: 'new-1', sections: [], replayed: false })
    page()
    fireEvent.click(commit())
    expect(await screen.findByText('7 C is ready.')).toBeInTheDocument()
    expect(addClass.mock.calls[0]![0]).toMatchObject({ schoolId: 'school-1', academicYearId: 'year-1', gradeLevel: '7', sectionLetter: 'C', copyFromSectionLetter: 'B', maxEnrollment: 20 })
    fireEvent.click(screen.getByRole('button', { name: 'Open 7 C' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: 'new-1' } })
  })

  it('sends “Add students” to the new class’s own Add students page', async () => {
    addClass.mockResolvedValue({ gradeLevel: '7', sectionLetter: 'C', registerSectionId: 'new-1', sections: [], replayed: false })
    page()
    fireEvent.click(commit())
    fireEvent.click(await screen.findByRole('button', { name: /students/i }))
    expect(navigate).toHaveBeenCalledWith({ to: '/classrooms/$sectionId', params: { sectionId: 'new-1' }, search: { tab: 'people', mode: 'add' } })
  })

  it('tries a lost save again under the same request id, without claiming nothing was saved', async () => {
    addClass.mockRejectedValueOnce(new Error('network'))
    addClass.mockResolvedValue({ gradeLevel: '7', sectionLetter: 'C', registerSectionId: 'new-1', sections: [], replayed: true })
    page()
    fireEvent.click(commit())
    expect(await screen.findByText(/Couldn't confirm 7 C was added/)).toBeInTheDocument()
    fireEvent.click(commit())
    await waitFor(() => expect(addClass).toHaveBeenCalledTimes(2))
    expect(addClass.mock.calls[1]![0].requestId).toBe(addClass.mock.calls[0]![0].requestId)
  })

  it('suggests the teacher with no homeroom from the nearest grade, not a kindergarten one', async () => {
    who.elenaTeaches = true
    addClass.mockResolvedValue({ gradeLevel: '7', sectionLetter: 'C', registerSectionId: 'new-1', sections: [], replayed: false })
    page()
    expect(screen.getByText('Teaches Grade 6 Science, no homeroom yet.')).toBeInTheDocument()
    fireEvent.click(commit())
    await waitFor(() => expect(addClass).toHaveBeenCalled())
    expect(addClass.mock.calls[0]![0]).toMatchObject({ classTeacherId: 't1' })
  })

  it('is for the admin and the principal', () => {
    who.adds = false
    page()
    expect(screen.getByText('Sections are set up by the office')).toBeInTheDocument()
  })
})
