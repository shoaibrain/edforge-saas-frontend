import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GRADING_POLICY, PROMOTION_RULES } from '../../../../../../../test-utils/fixtures/sample-school/scores'

const reads = vi.hoisted(() => ({ policies: {} as object, rules: {} as object }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useFramePage: () => {} }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school' }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => ({ data: { name: '2026–27' } }) }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => reads.policies }))
vi.mock('../../../../hooks/usePromotionRules', () => ({ usePromotionRules: () => reads.rules }))
vi.mock('../../../../lib/i18n', () => ({ useAcademicsI18n: () => ({ t: (key: string, v?: object) => (v ? `${key} ${JSON.stringify(v)}` : key), i18n: { language: 'en' } }) }))

import { GradingPoliciesRead } from '../GradingPoliciesRead'

const ok = (data: unknown) => ({ data, isError: false, refetch: vi.fn() })
const failed = { data: undefined, isError: true, refetch: vi.fn() }

describe('grading policies to read', () => {
  beforeEach(() => {
    reads.policies = ok([GRADING_POLICY])
    reads.rules = ok(PROMOTION_RULES)
  })

  it('says how grades work and how students move up, with nothing to press', () => {
    render(<GradingPoliciesRead />)
    expect(screen.getByText(/school\.gradingRead\.letters .*"aPct":90.*"bPct":80/)).toBeTruthy()
    expect(screen.getByText(/school\.gradingRead\.movesUpPlain .*"pass":60/)).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it.each(['policies', 'rules'] as const)('shows the failure, not a shorter page, when the %s read fails', (which) => {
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
