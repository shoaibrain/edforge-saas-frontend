import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const search = vi.hoisted(() => ({ current: {} as Record<string, string> }))
const read = vi.hoisted(() => ({ current: {} as object }))

vi.mock('@tanstack/react-router', () => ({ useParams: () => ({ examId: 'e1' }), useSearch: () => search.current }))
vi.mock('../../../hooks/useExamStage', () => ({ useExamStage: () => read.current }))
vi.mock('../../../components/exams/stage/TeacherScoring', () => ({ TeacherScoring: () => 'their papers' }))
vi.mock('../../../components/exams/stage/CheckScores', () => ({ CheckScores: () => 'every paper' }))
vi.mock('../../../components/exams/stage/ResultsStage', () => ({ ResultsStage: () => 'report cards' }))
vi.mock('../../../components/exams/stage/ScheduleStage', () => ({ ScheduleStage: () => 'schedule' }))
vi.mock('../ExamDetailPage', () => ({ ExamDetailPage: () => 'exam page' }))

import { ExamDetailModule } from '../$examId'

const stage = (o: object) => ({ scorer: true, on: true, loading: false, exam: { status: 'in_progress' }, ctx: { perms: {} }, ...o })

describe('the scores tab of an exam being scored', () => {
  beforeEach(() => {
    search.current = { tab: 'marks' }
  })

  it('gives a teacher their papers where score sheets are on', () => {
    read.current = stage({})
    render(<ExamDetailModule />)
    expect(screen.getByText('their papers')).toBeInTheDocument()
  })

  it.each([
    ['score sheets are off', { on: false }],
    ['the reader is not a teacher', { scorer: false }],
  ])('stays where %s', (_, o) => {
    read.current = stage(o)
    render(<ExamDetailModule />)
    expect(screen.getByText('exam page')).toBeInTheDocument()
  })
})

describe('an exam not yet read', () => {
  it('stands on the schedule page, loading or failed, so the older page never reads it a second time', () => {
    search.current = {}
    read.current = stage({ scorer: false, exam: undefined })
    render(<ExamDetailModule />)
    expect(screen.getByText('schedule')).toBeInTheDocument()
  })
})
