/// <reference types="@testing-library/jest-dom" />
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  cards: {} as { data?: unknown; isError?: boolean },
  grades: [] as unknown[],
  child: 'first',
  asked: vi.fn(),
}))

vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string, o?: { term?: string }) => (o?.term ? `${k} ${o.term}` : k) }) }))
vi.mock('@edforge/ui', () => ({
  ErrorState: ({ title }: { title: string }) => <p>{title}</p>,
  WidgetErrorBoundaryV2: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search }: { children: React.ReactNode; to: string; search?: Record<string, string> }) => <a href={`${to}?${new URLSearchParams(search)}`}>{children}</a>,
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: () => 'school' }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({}), useSettings: () => undefined }))
vi.mock('../../parent-portal/ParentPortalLayout', () => ({ useParentPortal: () => ({ activeChild: { studentId: state.child, schoolId: 'school', firstName: 'Ethan' } }) }))
const read = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: () => {} })
vi.mock('../../../hooks/usePortalScores', () => ({
  usePublishedCards: (studentId: string) => {
    state.asked(studentId)
    return { isError: false, refetch: () => {}, ...state.cards }
  },
}))
vi.mock('../../../hooks/usePortalStudentGrades', () => ({ usePortalStudentGrades: () => read({ grades: state.grades }) }))
vi.mock('../../../hooks/usePortalGradingPolicy', () => ({ usePortalGradingPolicy: () => read(undefined) }))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({
  usePortalCurrentAcademicYear: () => read({ id: 'year' }),
  usePortalGradingPeriods: () => read([{ id: 't1', name: 'Term 1' }]),
}))
vi.mock('../TermSwitcher', () => ({ TermSwitcher: () => null }))
vi.mock('../GpaHeroSection', () => ({ GpaHeroSection: () => <p>No grades yet.</p> }))
vi.mock('../SignalBanner', () => ({ SignalBanner: () => null }))
vi.mock('../GradedItemTimeline', () => ({ GradedItemTimeline: () => null }))

import ParentGradesPage from '../../parent-portal/ParentGradesPage'

const published = { data: { items: [{ cardId: 'c1', termId: 't1' }] } }
const noneYet = () => [screen.queryByText('No grades yet.'), screen.queryByText('grades.noGradesYet')]

beforeEach(() => {
  state.cards = {}
  state.grades = []
  state.child = 'first'
  state.asked.mockReset()
})

describe('a parent’s Grades and the published report card', () => {
  it('links to the report card of the child on show, and claims no grades are missing', () => {
    state.cards = published
    state.child = 'second'
    render(<ParentGradesPage />)
    expect(state.asked).toHaveBeenCalledWith('second')
    expect(screen.getByRole('link', { name: /myScores.cardTitle Term 1/ })).toHaveAttribute('href', '/parent-portal/grades?view=scores&child=second')
    noneYet().forEach((line) => expect(line).not.toBeInTheDocument())
  })

  it('says there are no grades once no card is published', () => {
    state.cards = { data: { items: [] } }
    render(<ParentGradesPage />)
    expect(screen.getByText('grades.noGradesYet')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('keeps the grades line, and nothing about report cards, where the school has not opened them', () => {
    state.cards = { data: null }
    render(<ParentGradesPage />)
    expect(screen.getByText('grades.noGradesYet')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /myScores/ })).not.toBeInTheDocument()
    expect(screen.queryByText('myScores.cardsError')).not.toBeInTheDocument()
  })

  it('says the report cards could not load, not that there are none', () => {
    state.cards = { isError: true }
    render(<ParentGradesPage />)
    expect(screen.getByText('myScores.cardsError')).toBeInTheDocument()
    noneYet().forEach((line) => expect(line).not.toBeInTheDocument())
  })

  it('keeps the grades it has when the school has not opened report cards', () => {
    state.cards = { data: null }
    state.grades = [{ gradeId: 'g', courseId: 'c', courseName: 'Math', isFinal: false, teacherId: 't' }]
    render(<ParentGradesPage />)
    expect(screen.getByText('Course by course')).toBeInTheDocument()
  })
})
