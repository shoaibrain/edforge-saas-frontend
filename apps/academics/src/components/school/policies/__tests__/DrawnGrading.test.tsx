import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'

const state = vi.hoisted(() => ({ can: true, policies: [] as unknown[], rules: [] as unknown[], navigate: vi.fn(), waiting: false }))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => state.navigate,
  Link: ({ to, search, children, ...rest }: { to: string; search?: Record<string, string>; children: ReactNode }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ view: true, create: state.can, edit: state.can, delete: state.can, manage: state.can }) }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'GENERIC' }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => (state.waiting ? { data: undefined, isLoading: false, isError: false, fetchStatus: 'paused', refetch: vi.fn() } : { data: state.policies, isLoading: false, isError: false }) }))
vi.mock('../../../../hooks/usePromotionRules', () => ({ usePromotionRules: () => ({ data: state.rules, isLoading: false, isError: false }) }))

import { DrawnGrading } from '../DrawnGrading'

const band = (letter: string, minPercentage: number, maxPercentage: number) => ({ letter, minPercentage, maxPercentage, gpaPoints: 0, isPassing: minPercentage >= 40 })
const policy = {
  policyId: 'p-1',
  policyName: 'Default',
  isDefault: true,
  schemeType: 'letter_gpa',
  minimumPassingGrade: 40,
  letterGrades: [band('A', 90, 100), band('B', 80, 89.99), band('E', 0, 79.99)],
  categoryWeights: [
    { categoryId: 'c', categoryName: 'Classwork', weight: 40 },
    { categoryId: 'e', categoryName: 'Exam', weight: 60 },
  ],
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  state.can = true
  state.policies = [policy]
  state.rules = []
  state.waiting = false
  state.navigate.mockReset()
})

describe('grading settings page', () => {
  it('writes the policy as sentences and opens its editor, to come back here', () => {
    render(<DrawnGrading />)
    fireEvent.click(screen.getByRole('button', { name: 'a letter, A to E' }))
    expect(state.navigate).toHaveBeenLastCalledWith({ to: '/classrooms', search: { tab: 'policies', mode: 'edit', policy: 'p-1', from: 'settings' } })
    expect(document.body.textContent).toContain('A is 90 and up, B is 80 and up')
    expect(screen.getByRole('button', { name: 'Classwork 40% and Exam 60%' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Default policy, promotion rules, try a score and more' })).toHaveAttribute('href', '/classrooms?tab=policies')
  })

  it('offers the first policy when there is none', () => {
    state.policies = []
    render(<DrawnGrading />)
    expect(screen.getByRole('link', { name: 'New policy' })).toHaveAttribute('href', '/classrooms?tab=policies&mode=new&from=settings')
  })

  it('does not offer a first policy while the policies are still waiting to be read', () => {
    state.waiting = true
    render(<DrawnGrading />)
    expect(screen.queryByRole('link', { name: 'New policy' })).toBeNull()
    expect(screen.getByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
  })

  it('reads only for someone who cannot change grading', () => {
    state.can = false
    render(<DrawnGrading />)
    expect(screen.getByText('A principal or an organization admin can change these.')).toBeInTheDocument()
  })
})
