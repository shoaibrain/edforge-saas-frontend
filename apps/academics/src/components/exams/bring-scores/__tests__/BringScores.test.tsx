import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BringScores } from '../BringScores'

const addMany = vi.fn()
const state = {
  denied: false, loading: false, missing: false, error: null, canEdit: true, reload: vi.fn(), addMany,
  section: undefined, exam: { examId: 'ex1', examName: 'Unit test 2' },
  paper: { examCourseId: 'p1', maxMarks: 100, passingMarks: 60 },
  parts: [{ code: 'whole', label: 'Score', full: 100, pass: 60 }],
  get mine() { return this.writes ?? this.parts },
  writes: undefined as { code: string; label: string; full: number; pass: number }[] | undefined,
  rows: [
    { enrollmentId: 'e1', studentId: 's1', name: 'Ava Brooks', studentNumber: '1001' },
    { enrollmentId: 'e2', studentId: 's2', name: 'Liam Carter', studentNumber: '1002' },
  ],
  saved: new Map<string, unknown>(),
  edits: {} as Record<string, unknown>,
  unsaved: {} as Record<string, string>,
}
vi.mock('../../../../hooks/useEnterScores', () => ({ useEnterScores: () => state }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

const bring = (csv: string) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  const file = new File([csv], 'scores.csv', { type: 'text/csv' })
  file.arrayBuffer = () => Promise.resolve(new TextEncoder().encode(csv).buffer as ArrayBuffer)
  fireEvent.change(input, { target: { files: [file] } })
}

describe('Bring scores in', () => {
  beforeEach(() => {
    addMany.mockReset().mockResolvedValue('added')
    state.saved = new Map()
    state.edits = {}
    state.unsaved = {}
    state.writes = undefined
    state.parts = [{ code: 'whole', label: 'Score', full: 100, pass: 60 }]
  })

  it("takes only the parts this teacher scores, and says the other teacher's were left", async () => {
    state.parts = [{ code: 'theory', label: 'Theory', full: 75, pass: 45 }, { code: 'practical', label: 'Practical', full: 25, pass: 15 }]
    state.writes = [state.parts[0]!]
    render(<BringScores sectionId="sec1" />)
    bring('Name,Theory,Practical\nAva Brooks,50,14\n')
    expect(await screen.findByText("The file also has Practical. Another teacher scores it, so it's left as it is.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /add/i }))
    await waitFor(() => expect(addMany).toHaveBeenCalledWith({ e1: { components: { theory: '50' } } }))
  })

  it('writes nothing until every question is answered, then adds only the rows that can stand', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Name,Exam no.,Score\nAva Brooks,1001,80\nLiam Carter,1002,120\n')
    const add = await screen.findByRole('button', { name: /add/i })
    expect(add).toBeDisabled()
    expect(addMany).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Leave this one out' }))
    await waitFor(() => expect(add).toBeEnabled())
    fireEvent.click(add)
    await waitFor(() => expect(addMany).toHaveBeenCalledWith({ e1: { text: '80' } }))
  })

  it('folds an answered question to the answer given, and Change asks it again', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Name,Exam no.,Score\nAva Brooks,1001,80\nLiam Carter,1002,120\n')
    fireEvent.click(await screen.findByRole('button', { name: 'Leave this one out' }))
    expect(screen.queryByRole('button', { name: 'Leave this one out' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    expect(screen.getByRole('button', { name: 'Leave this one out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add/i })).toBeDisabled()
  })

  it('says what is missing when the columns cannot be matched', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Student,Notes\nAva Brooks,good\n')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Score/)
  })

  it('adds nothing when the file holds what is saved already, and says so', async () => {
    state.saved = new Map([['e1', { rawScore: 80 }]])
    render(<BringScores sectionId="sec1" />)
    bring('Name,Score\nAva Brooks,80\n')
    expect(await screen.findByText('1 score is already saved as the sheet has it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add/i })).toBeDisabled()
  })

  it('shows a score typed on this device and not sent yet before the sheet replaces it', async () => {
    state.edits = { e1: { text: '70' } }
    state.unsaved = { e1: 'unsent' }
    render(<BringScores sectionId="sec1" />)
    bring('Name,Score\nAva Brooks,80\n')
    expect(await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'saved 70 · sheet 80')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add/i })).toBeDisabled()
  })

  it('says to check again when a score changed since the check', async () => {
    addMany.mockResolvedValue('changed')
    render(<BringScores sectionId="sec1" />)
    bring('Name,Score\nAva Brooks,80\n')
    fireEvent.click(await screen.findByRole('button', { name: /add/i }))
    expect(await screen.findByText(/changed after you checked/)).toBeInTheDocument()
  })

  it('refuses two columns that could be the score', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Name,Marks,Total\nAva Brooks,80,100\n')
    expect(await screen.findByText('Two columns could be Score: Marks, Total. Keep one and bring the sheet again.')).toBeInTheDocument()
  })

  it.each(['"7,5"', '50%'])('asks about a CSV cell like %s instead of reading another number from it', async (cell) => {
    render(<BringScores sectionId="sec1" />)
    bring(`Name,Score\nAva Brooks,${cell}\n`)
    expect(await screen.findByText('1 Score cell is not a score')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add/i })).toBeDisabled()
  })

  it('says a name two students share is shared, not that the student is missing', async () => {
    const rows = state.rows
    state.rows = [...rows, { enrollmentId: 'e3', studentId: 's3', name: 'Ava Brooks', studentNumber: '1003' }]
    render(<BringScores sectionId="sec1" />)
    bring('Name,Score\nAva Brooks,80\n')
    expect(await screen.findByText('Two students are named Ava Brooks')).toBeInTheDocument()
    expect(screen.getByText(/Row 2 has no number that tells them apart/)).toBeInTheDocument()
    expect(screen.queryByText(/is not in this class/)).not.toBeInTheDocument()
    state.rows = rows
  })
})
