import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GRADING_POLICY, PROMOTION_RULES } from '../../../../../../../test-utils/fixtures/sample-school/scores'

const reads = vi.hoisted(() => ({ policies: {} as object, rules: {} as object, grades: {} as object, year: {} as object }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => reads.grades }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useFramePage: () => {} }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school' }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => reads.year }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => reads.policies }))
vi.mock('../../../../hooks/usePromotionRules', () => ({ usePromotionRules: () => reads.rules }))
vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (key: string, v?: object) => (v ? `${key} ${JSON.stringify(v)}` : key), i18n: { language: 'en' } }) }))

import { GradingPoliciesRead } from '../GradingPoliciesRead'

const ok = (data: unknown) => ({ data, isError: false, refetch: vi.fn() })
const failed = { data: undefined, isError: true, refetch: vi.fn() }

describe('grading policies to read', () => {
  beforeEach(() => {
    reads.year = ok({ name: '2026–27' })
    reads.policies = ok([GRADING_POLICY])
    reads.rules = ok(PROMOTION_RULES)
    reads.grades = { options: PROMOTION_RULES.map((r) => ({ value: r.gradeLevel })), isLoading: false, failed: false, retry: vi.fn() }
  })

  it('says how grades work and how students move up, with nothing to press', () => {
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/school\.gradingRead\.letters .*"aPct":90.*"bPct":80/)).toBeTruthy()
    expect(screen.getByText(/school\.gradingRead\.movesUpPlain .*"pass":"60%"/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('names the grades when only one has a rule of its own', () => {
    reads.rules = ok([{ ...PROMOTION_RULES[PROMOTION_RULES.length - 1], passingThresholdPct: 40 }])
    render(<GradingPoliciesRead />)
    expect(screen.queryByText(/movesUp(Plain)? /)).toBeNull()
    expect(screen.getByText(/movesUpFor\w* .*"pass":"40%"/)).toBeTruthy()
    expect(screen.getByText(/movesUpFor .*"pass":"60%","attendance":"90%"/)).toBeTruthy()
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

  it.each(['year', 'policies', 'rules'] as const)('shows the failure, not a shorter page, when the %s read fails', (which) => {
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
