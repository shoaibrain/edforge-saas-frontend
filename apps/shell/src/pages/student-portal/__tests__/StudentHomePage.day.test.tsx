/// <reference types="@testing-library/jest-dom" />
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const report = vi.hoisted(() => ({ read: {} as { data?: unknown; isError?: boolean }, go: vi.fn() }))
const today = vi.hoisted(() => ({ served: false }))
const work = vi.hoisted(() => ({ queries: [] as { isError: boolean; data?: unknown[] }[] }))
vi.mock('../../../config/nav-v2', () => ({ v2FrameOn: () => true }))
vi.mock('../../../config/nav-v2-pages', () => ({ hasV2Page: () => today.served }))
vi.mock('../../../hooks/usePortalScores', () => ({ usePublishedCards: () => ({ isError: false, refetch: () => {}, ...report.read }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => report.go }))
vi.mock('../StudentPortalLayout', () => ({ useStudentPortal: () => ({ studentId: 's', studentProfile: { firstName: 'Ethan', schoolId: 'x' } }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: () => 'x' }))
vi.mock('../../../lib/shell-context', () => ({ useShell: () => ({}) }))
vi.mock('@edforge/date-utils', () => ({ formatSchoolDate: () => 'Jan 5', schoolDayOf: () => null, useSchoolToday: () => '2027-02-10' }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
vi.mock('@edforge/ui', () => ({ OverviewSection: ({ rows }: { rows: { key: string; value: string; sub?: string; onSelect?: () => void }[] }) => <><p>record</p>{rows.map((r) => <p key={r.key} onClick={r.onSelect}>{`${r.key} ${r.value} ${r.sub ?? ''}`.trim()}</p>)}</>, WidgetErrorBoundaryV2: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
const none = () => ({ data: undefined, isLoading: false, refetch: () => {} })
vi.mock('../../../hooks/usePortalStudentGrades', () => ({ usePortalStudentGrades: () => none() }))
vi.mock('../../../hooks/usePortalStudentAttendance', () => ({ usePortalAttendanceSummary: () => none() }))
vi.mock('../../../hooks/useStudentSections', () => ({ useStudentSections: () => none() }))
vi.mock('../../../hooks/usePortalShiftDay', () => ({ usePortalShiftDay: () => ({ ...none(), date: '2027-02-10' }) }))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({ usePortalGradingPeriods: () => none() }))
vi.mock('../../../hooks/useStudentClasswork', () => ({ useStudentClasswork: () => ({ ...none(), queries: work.queries }) }))
vi.mock('../../portal-shared/HeroGreeting', () => ({ HeroGreeting: () => null }))
vi.mock('../../portal-shared/AssignmentList', () => ({ AssignmentList: () => <p>assignments</p> }))
vi.mock('../../portal-shared/PortalLoadFailed', () => ({ PortalLoadFailed: () => <p>could not load</p> }))
vi.mock('../../portal-shared/TodayTimeline', () => ({ TodayTimeline: () => <p>the day</p> }))

import StudentHomePage from '../StudentHomePage'

beforeEach(() => {
  today.served = false
  work.queries = []
  report.read = {}
  report.go.mockReset()
})

describe('StudentHomePage', () => {
  it('draws the day while it is the student’s Today', () => {
    render(<StudentHomePage />)
    expect(screen.getByText('the day')).toBeInTheDocument()
  })

  it('is only the record once the new Today holds the day', () => {
    today.served = true
    render(<StudentHomePage />)
    expect(screen.getByText('record')).toBeInTheDocument()
    expect(screen.queryByText('the day')).not.toBeInTheDocument()
  })

  it('does not count open assignments it could not read', () => {
    today.served = true
    work.queries = [{ isError: true }]
    render(<StudentHomePage />)
    expect(screen.getByText('assignments — empty.retry')).toBeInTheDocument()
  })

  it('keeps loaded assignments when a refetch fails', () => {
    work.queries = [{ isError: true, data: [] }]
    render(<StudentHomePage />)
    expect(screen.getByText('assignments')).toBeInTheDocument()
    expect(screen.queryByText('could not load')).not.toBeInTheDocument()
  })

  it('says assignments could not load when a class has nothing', () => {
    work.queries = [{ isError: true }]
    render(<StudentHomePage />)
    expect(screen.getByText('could not load')).toBeInTheDocument()
  })

  it('leads to the published report card', () => {
    report.read = { data: { items: [{ cardId: 'c1', publishedAt: '2027-01-05T10:00:00Z' }] } }
    render(<StudentHomePage />)
    fireEvent.click(screen.getByText('report Jan 5'))
    expect(report.go).toHaveBeenCalledWith({ to: '/academics/exams/$examId', params: { examId: 'mine' } })
  })

  it.each([['none is published', { data: { items: [] } }], ['the school has not opened them', { data: null }]])('has no report card row when %s', (_name, read) => {
    report.read = read
    render(<StudentHomePage />)
    expect(screen.queryByText(/^report/)).not.toBeInTheDocument()
  })

  it('says the report card could not be read', () => {
    report.read = { isError: true }
    render(<StudentHomePage />)
    expect(screen.getByText('report — empty.retry')).toBeInTheDocument()
  })
})
