import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BringScores } from '../BringScores'

const addMany = vi.fn()
const state = {
  denied: false, loading: false, missing: false, error: null, canEdit: true, reload: vi.fn(), addMany,
  section: undefined, exam: { examId: 'ex1', examName: 'Unit test 2' },
  paper: { examCourseId: 'p1', maxMarks: 100, passingMarks: 60 },
  parts: [{ code: 'whole', label: 'Score', full: 100, pass: 60 }],
  rows: [
    { enrollmentId: 'e1', studentId: 's1', name: 'Ava Brooks', studentNumber: '1001' },
    { enrollmentId: 'e2', studentId: 's2', name: 'Liam Carter', studentNumber: '1002' },
  ],
  saved: new Map(),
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
  beforeEach(() => addMany.mockReset().mockResolvedValue(true))

  it('writes nothing until every question is answered, then adds only the rows that can stand', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Name,Exam no.,Score\nAva Brooks,1001,80\nLiam Carter,1002,120\n')
    const add = await screen.findByRole('button', { name: /add/i })
    expect(add).toBeDisabled()
    expect(addMany).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /leave out/i }))
    await waitFor(() => expect(add).toBeEnabled())
    fireEvent.click(add)
    await waitFor(() => expect(addMany).toHaveBeenCalledWith({ e1: { text: '80' } }))
  })

  it('says what is missing when the columns cannot be matched', async () => {
    render(<BringScores sectionId="sec1" />)
    bring('Student,Notes\nAva Brooks,good\n')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Score/)
  })
})
