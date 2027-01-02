import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type * as Ui from '@edforge/ui'
import { GRADING_POLICY, PROMOTION_RULES } from '../../../../../../../test-utils/fixtures/sample-school/scores'

const reads = vi.hoisted(() => ({ policies: {} as object, rules: {} as object, grades: {} as object, year: {} as object, periods: {} as object, online: true }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => reads.grades }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useFramePage: () => {} }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school' }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => reads.year }))
vi.mock('../../../../hooks/useSchool', () => ({ useGradingPeriods: () => reads.periods }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<typeof Ui>()), useOnlineStatus: () => reads.online, OfflineBanner: ({ message }: { message: string }) => <p>{message}</p> }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => reads.policies }))
vi.mock('../../../../hooks/usePromotionRules', () => ({ usePromotionRules: () => reads.rules }))
vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (key: string, v?: object) => (v ? `${key} ${JSON.stringify(v)}` : key), i18n: { language: 'en' } }) }))

import { GradingPoliciesRead } from '../GradingPoliciesRead'

const ok = (data: unknown) => ({ data, isError: false, refetch: vi.fn() })
const failed = { data: undefined, isError: true, refetch: vi.fn() }

describe('grading policies to read', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  beforeEach(() => {
    reads.online = true
    reads.periods = ok([{ termId: 't2', name: 'Winter term', startDate: '2026-11-30', endDate: '2027-02-26', sequence: 2, isCurrent: true, gradesDueDate: '2027-02-26' }])
    reads.year = ok({ name: '2026–27' })
    reads.policies = ok([GRADING_POLICY])
    reads.rules = ok(PROMOTION_RULES)
    reads.grades = { options: PROMOTION_RULES.map((r) => ({ value: r.gradeLevel })), isLoading: false, failed: false, retry: vi.fn() }
  })

  it('says how grades work and how students move up, with nothing to press', () => {
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/school\.gradingRead\.letters .*"aPct":90.*"bPct":80/)).toBeTruthy()
    expect(screen.getByText(/school\.gradingRead\.movesUpPassed /)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('says when scores are due, and calls it the last day of term only when it is', () => {
    const { unmount } = render(<GradingPoliciesRead />)
    expect(screen.getByText(/scoresUntilLastDay .*February 26/)).toBeTruthy()
    unmount()
    reads.periods = ok([{ termId: 't2', startDate: '2026-11-30', endDate: '2027-02-26', sequence: 2, isCurrent: true, gradesDueDate: '2027-02-19' }])
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/scoresUntil .*February 19/)).toBeTruthy()
  })

  it('says nothing about a date the term does not have', () => {
    reads.periods = ok([{ termId: 't2', startDate: '2026-11-30', endDate: '2027-02-26', sequence: 2, isCurrent: true }])
    render(<GradingPoliciesRead />)
    expect(screen.queryByText(/scoresUntil/)).toBeNull()
  })

  it('keeps what was read when offline, and says so', () => {
    reads.online = false
    reads.policies = { ...ok([GRADING_POLICY]), dataUpdatedAt: Date.now() }
    reads.rules = { ...ok(PROMOTION_RULES), dataUpdatedAt: Date.now() }
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/school\.gradingRead\.offline /)).toBeTruthy()
    expect(screen.getByText('school.gradingRead.scores')).toBeTruthy()
  })

  it('shows the failure when offline with nothing saved', () => {
    reads.online = false
    reads.policies = { data: undefined, isError: false, refetch: vi.fn() }
    render(<GradingPoliciesRead />)
    expect(screen.getByText('school.gradingRead.errorTitle')).toBeTruthy()
  })

  it('says who the policies are for to someone who may not read them', () => {
    render(<GradingPoliciesRead refused />)
    expect(screen.getByText('Grading policies are for teachers and school leaders')).toBeTruthy()
    expect(screen.getByText('Your principal can tell you how grades are worked out.')).toBeTruthy()
    expect(screen.queryByText('school.gradingRead.scores')).toBeNull()
  })

  const minimum = (attendance: number) => ok(PROMOTION_RULES.map((r) => ({ ...r, minAttendancePct: attendance })))

  it('says nothing about attendance when no rule sets a minimum', () => {
    reads.rules = minimum(0)
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/movesUpPassed /)).toBeTruthy()
    expect(screen.queryByText(/movesUpPassedAttendance/)).toBeNull()
  })

  it('says the attendance minimum the rules give', () => {
    reads.rules = minimum(75)
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/movesUpPassedAttendance .*"attendance":"75%"/)).toBeTruthy()
    expect(screen.queryByText(/movesUpPassed /)).toBeNull()
  })

  it('names the grades when their minimums differ, and gives a grade without a rule none', () => {
    reads.rules = ok([{ ...PROMOTION_RULES[PROMOTION_RULES.length - 1], minAttendancePct: 75 }])
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/movesUpPassedAttendanceFor .*"attendance":"75%"/)).toBeTruthy()
    expect(screen.getByText(/movesUpPassedFor /)).toBeTruthy()
  })

  it('reads A and B from the plain letters when the school uses signs', () => {
    const letter = (letter: string, minPercentage: number) => ({ letter, minPercentage, maxPercentage: 100, gpaPoints: 0, isPassing: true })
    reads.policies = ok([{ ...GRADING_POLICY, letterGrades: [letter('A', 93), letter('A-', 90), letter('B+', 87), letter('B', 83), letter('B-', 80), letter('F', 0)] }])
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/lettersSigned .*"aPct":93.*"bPct":83/)).toBeTruthy()
  })

  it('shows the failure when the school\'s grades cannot be read', () => {
    reads.grades = { options: [], isLoading: false, failed: true, retry: vi.fn() }
    render(<GradingPoliciesRead />)
    expect(screen.getByText('school.gradingRead.errorTitle')).toBeTruthy()
  })

  it.each(['year', 'policies', 'rules', 'periods'] as const)('shows the failure, not a shorter page, when the %s read fails', (which) => {
    reads[which] = failed
    render(<GradingPoliciesRead />)
    expect(screen.getByText('school.gradingRead.errorTitle')).toBeTruthy()
    expect(screen.queryByText('school.gradingRead.scores')).toBeNull()
  })

  it('says there are none when no policy is the default', () => {
    reads.policies = ok([])
    render(<GradingPoliciesRead />)
    expect(screen.getByText('school.gradingRead.emptyTitle')).toBeTruthy()
  })
})
