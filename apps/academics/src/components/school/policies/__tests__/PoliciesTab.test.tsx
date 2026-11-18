/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PoliciesTab } from '../PoliciesTab'

let search: Record<string, unknown> = {}
const navigate = vi.fn((opts: { search?: unknown }) => {
  if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
})
const update = vi.fn()
const create = vi.fn()
const updateService = vi.fn()
const backendPending = vi.fn()

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => ({ create: true, edit: true }) }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../lib/backend-pending', () => ({ backendPending: (...a: unknown[]) => backendPending(...a) }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y' } }) }))
vi.mock('../../../../hooks/useSections', () => ({ useSections: () => ({ data: { pages: [{ items: [], total: 8 }] } }), getSectionTotalFromPages: () => 8 }))
vi.mock('../../../../services/academics.service', async () => ({
  ...(await vi.importActual<object>('../../../../services/academics.service')),
  updateGradingPolicy: (...a: unknown[]) => updateService(...a),
}))

const standard = {
  policyId: 'p1',
  schoolId: 'school-1',
  policyName: 'Standard grading',
  gpaScale: '4.0',
  schemeType: 'letter_gpa',
  roundingRule: 'nearest',
  minimumPassingGrade: 35,
  isDefault: true,
  isActive: true,
  createdAt: '2026-05-01',
  updatedAt: '2026-10-19',
  letterGrades: [
    { letter: 'A', minPercentage: 80, maxPercentage: 100, gpaPoints: 4, isPassing: true },
    { letter: 'C', minPercentage: 35, maxPercentage: 79.99, gpaPoints: 2, isPassing: true },
    { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0, isPassing: false },
  ],
  categoryWeights: [{ categoryId: 'tests', categoryName: 'Tests', weight: 100 }],
}
const draftPolicy = { ...standard, policyId: 'p2', policyName: 'Pre-primary descriptive', isDefault: false }

vi.mock('../../../../hooks/useGrades', () => ({
  gradeKeys: { policyList: (s: string) => ['grades', 'policies', s] },
  useGradingPolicies: () => ({ data: [draftPolicy, standard], isLoading: false }),
  useCreateGradingPolicy: () => ({ mutateAsync: (...a: unknown[]) => create(...a), isPending: false }),
  useUpdateGradingPolicy: () => ({ mutateAsync: (...a: unknown[]) => update(...a), isPending: false }),
}))

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

beforeEach(() => {
  search = {}
  ;[navigate, update, create, updateService, backendPending].forEach((f) => f.mockReset())
  navigate.mockImplementation((opts: { search?: unknown }) => {
    if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
  })
})

describe('PoliciesTab', () => {
  it('shows the default first, with its scale, weights and health line', () => {
    wrap(<PoliciesTab />)
    const cards = screen.getAllByRole('article')
    expect(cards[0]).toHaveAccessibleName('Standard grading')
    expect(within(cards[0]).getByText('Grades all 8 classrooms · letter and GPA on a 4.0 scale · every term')).toBeInTheDocument()
    expect(within(cards[0]).getByText('Scale covers 0–100 with no gaps · weights total 100% · pass mark starts a letter')).toBeInTheDocument()
    expect(within(cards[1]).getByRole('button', { name: 'Make default' })).toBeInTheDocument()
  })

  it('Try a score rounds first, then matches a letter', async () => {
    wrap(<PoliciesTab />)
    const input = screen.getByRole('spinbutton', { name: 'Term mark, percent' })
    await userEvent.clear(input)
    await userEvent.type(input, '79.996')
    const tryCard = screen.getByRole('complementary', { name: 'Try a score' })
    expect(within(tryCard).getByText('A')).toBeInTheDocument()
    expect(within(tryCard).getByText('Passes')).toBeInTheDocument()
    await userEvent.clear(input)
    await userEvent.type(input, '34.99')
    expect(screen.getByText('Below the 35% pass mark')).toBeInTheDocument()
  })

  it('Make default sets the new default before clearing the old one', async () => {
    updateService.mockResolvedValue({})
    wrap(<PoliciesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Make default' }))
    expect(updateService.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['p2', { isDefault: true }],
      ['p1', { isDefault: false }],
    ])
  })
})

describe('PolicyEditor', () => {
  it('Save goes to the first problem and does not save', async () => {
    search = { mode: 'edit', policy: 'p1' }
    wrap(<PoliciesTab />)
    const to = screen.getByRole('spinbutton', { name: 'C to percent' })
    await userEvent.clear(to)
    await userEvent.type(to, '78')
    expect(screen.getAllByText('78.01 to 79.99 has no letter. Start A lower or end C higher.').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Save policy' }))
    expect(update).not.toHaveBeenCalled()
  })

  it('the default cannot be switched off here', () => {
    search = { mode: 'edit', policy: 'p1' }
    wrap(<PoliciesTab />)
    expect(screen.getByRole('switch')).toBeDisabled()
  })

  it('saves the whole policy, and a GPA scale change waits on the backend', async () => {
    update.mockResolvedValue({})
    search = { mode: 'edit', policy: 'p1' }
    wrap(<PoliciesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'GPA scale' }))
    await userEvent.click(await screen.findByRole('option', { name: '5.0' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save policy' }))
    expect(backendPending).toHaveBeenCalledWith('GPA scale', ['PATCH /academics/grading-policies/:id · gpaScale, schemeType, divisions'], { everyClick: true })
    expect(update.mock.calls[0][0]).toMatchObject({ policyId: 'p1', data: { policyName: 'Standard grading', minimumPassingGrade: 35, dropLowestScores: [] } })
  })
})
