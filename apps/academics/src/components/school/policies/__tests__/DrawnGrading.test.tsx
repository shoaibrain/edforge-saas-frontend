import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import type * as Channel from '@edforge/config/school-context-channel'
import type * as Ui from '@edforge/ui'

const state = vi.hoisted(() => ({ can: true, policies: [] as unknown[], rules: [] as unknown[], navigate: vi.fn(), waiting: false, rulesFail: false, retryRules: vi.fn(), due: {} as { date?: string; lastDay?: boolean }, online: true, personas: ['admin'] as string[] }))

vi.mock('@edforge/config/school-context-channel', async (original) => ({ ...(await original<typeof Channel>()), navigateApp: state.navigate }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => state.personas, useResourcePermissions: () => ({ view: true, create: state.can, edit: state.can, delete: state.can, manage: state.can }) }))
vi.mock('../useScoresDue', () => ({ useScoresDue: () => ({ ...state.due, isLoading: false, isError: false, refetch: vi.fn() }) }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y1' } }) }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<typeof Ui>()), useOnlineStatus: () => state.online }))
vi.mock('../../../../hooks/useGrades', () => ({ useGradingPolicies: () => (state.waiting ? { data: undefined, isLoading: false, isError: false, fetchStatus: 'paused', refetch: vi.fn() } : { data: state.policies, isLoading: false, isError: false }) }))
vi.mock('../../../../hooks/usePromotionRules', () => ({ usePromotionRules: () => ({ data: state.rulesFail ? undefined : state.rules, isLoading: false, isError: state.rulesFail, refetch: state.retryRules }) }))
vi.mock('@edforge/api-client/school-reads', () => ({ useSchoolEnabledGradeOptions: () => ({ options: ['8', '9', '10'].map((value) => ({ value })), isLoading: false, failed: false, retry: vi.fn() }) }))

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
  state.rulesFail = false
  state.due = {}
  state.online = true
  state.personas = ['admin']
  state.navigate.mockReset()
})

describe('grading settings page', () => {
  it('writes the policy as sentences and opens its editor, to come back here', () => {
    render(<DrawnGrading schoolId="school-1" />)
    fireEvent.click(screen.getByRole('button', { name: 'a letter, A to E' }))
    expect(state.navigate).toHaveBeenLastCalledWith('/academics/classrooms?tab=policies&mode=edit&policy=p-1&from=settings')
    expect(document.body.textContent).toContain('A is 90 and up, B is 80 and up')
    expect(screen.getByRole('button', { name: '40%' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'passed' })).toBeInTheDocument()
    expect(document.body.textContent).toContain('counts Classwork 40% and Exam 60%')
  })

  it('offers the first policy when there is none', () => {
    state.policies = []
    render(<DrawnGrading schoolId="school-1" />)
    expect(screen.getByRole('link', { name: 'New policy' })).toHaveAttribute('href', '/academics/classrooms?tab=policies&mode=new&from=settings')
  })

  it('does not offer a first policy while the policies are still waiting to be read', () => {
    state.waiting = true
    render(<DrawnGrading schoolId="school-1" />)
    expect(screen.queryByRole('link', { name: 'New policy' })).toBeNull()
    expect(screen.getByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
  })

  it('reads only for someone who cannot change grading', () => {
    state.can = false
    render(<DrawnGrading schoolId="school-1" />)
    expect(screen.getByText('An organization admin changes these.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  const rule = (gradeLevel: string, minAttendancePct: number, isActive = true) => ({ gradeLevel, passingThresholdPct: 45, minAttendancePct, isActive })

  it('says nothing about attendance when no rule sets a minimum', () => {
    state.rules = ['8', '9', '10'].map((g) => rule(g, 0))
    render(<DrawnGrading schoolId="school-1" />)
    expect(document.body.textContent).toContain('A student moves up when every subject is passed.')
    expect(document.body.textContent).not.toContain('attendance')
    fireEvent.click(screen.getByRole('button', { name: 'passed' }))
    expect(state.navigate).toHaveBeenCalled()
  })

  it('says the attendance minimum the rules give, and opens the rules from it', () => {
    state.rules = ['8', '9', '10'].map((g) => rule(g, 75))
    render(<DrawnGrading schoolId="school-1" />)
    expect(document.body.textContent).toContain('A student moves up when every subject is passed and attendance is at least 75%.')
    fireEvent.click(screen.getByRole('button', { name: '75%' }))
    expect(state.navigate).toHaveBeenCalled()
  })

  it('names the grades when their minimums differ, and gives a grade without an active rule none', () => {
    state.rules = [rule('10', 75), rule('9', 99, false)]
    render(<DrawnGrading schoolId="school-1" />)
    expect(document.body.textContent).toMatch(/Grade 10: a student moves up when every subject is passed and attendance is at least 75%\./)
    expect(document.body.textContent).not.toContain('99%')
  })

  it('says the promotion rules did not load, and reads them again', () => {
    state.rulesFail = true
    render(<DrawnGrading schoolId="school-1" />)
    fireEvent.click(screen.getByRole('button', { name: /try again|retry/i }))
    expect(state.retryRules).toHaveBeenCalled()
  })

  it('takes A and B from the plain letters when the school uses signs', () => {
    state.policies = [{ ...policy, letterGrades: [band('A', 93, 100), band('A-', 90, 92.99), band('B+', 87, 89.99), band('B', 83, 86.99), band('F', 0, 82.99)] }]
    render(<DrawnGrading schoolId="school-1" />)
    expect(screen.getByRole('button', { name: 'a letter, A to F, with + and −' })).toBeInTheDocument()
    expect(document.body.textContent).toContain('A is 93 and up, B is 83 and up')
  })

  it('says when scores are due', () => {
    state.due = { date: '2027-02-26', lastDay: true }
    render(<DrawnGrading schoolId="school-1" />)
    expect(document.body.textContent).toContain('Teachers enter scores until the last day of term, February 26 this term')
  })

  it('refuses someone who does not lead the school, with nothing to open', () => {
    state.personas = ['teacher']
    render(<DrawnGrading schoolId="school-1" />)
    expect(screen.getByText('School settings are for the school’s leaders')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /a letter/ })).toBeNull()
  })
})
