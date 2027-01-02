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

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => search }))
const rights = vi.hoisted(() => ({ manage: true }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => rights, useAcadFlag: () => false }))
vi.mock('../PromotionRules', () => ({ PromotionRules: () => null }))
vi.mock('../../../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../../../hooks', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y' } }) }))
const sections = vi.hoisted(() => ({ total: 8 }))
vi.mock('../../../../hooks/useSections', () => ({ useSections: () => ({ data: { pages: [{ items: [], total: sections.total }] } }), getSectionTotalFromPages: () => sections.total }))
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
let standardOverride: Record<string, unknown> | null = null
let refused = false

vi.mock('../../../../hooks/useGrades', () => ({
  gradeKeys: { policyList: (s: string) => ['grades', 'policies', s] },
  useGradingPolicies: () => (refused ? { data: undefined, isLoading: false, isError: true, refetch: vi.fn() } : { data: [draftPolicy, standardOverride ?? standard], isLoading: false }),
  useCreateGradingPolicy: () => ({ mutateAsync: (...a: unknown[]) => create(...a), isPending: false }),
  useUpdateGradingPolicy: () => ({ mutateAsync: (...a: unknown[]) => update(...a), isPending: false }),
}))

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)

beforeEach(() => {
  search = {}
  standardOverride = null
  refused = false
  sections.total = 8
  ;[navigate, update, create, updateService].forEach((f) => f.mockReset())
  rights.manage = true
  navigate.mockImplementation((opts: { search?: unknown }) => {
    if (typeof opts.search === 'function') search = (opts.search as (p: Record<string, unknown>) => Record<string, unknown>)(search)
  })
})

describe('PoliciesTab', () => {
  it('without the right, shows the policies and no way to change them, even from an editor address', () => {
    rights.manage = false
    search = { mode: 'new' }
    wrap(<PoliciesTab />)
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /New policy|Edit|Make default/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Only the school admin changes grade scales and promotion rules\./)).toBeInTheDocument()
  })

  it('shows the default first, with its scale, weights and health line', () => {
    wrap(<PoliciesTab />)
    const cards = screen.getAllByRole('article')
    expect(cards[0]).toHaveAccessibleName('Standard grading')
    expect(within(cards[0]).getByText('Grades all 8 classrooms · letter and GPA on a 4.0 scale · every term')).toBeInTheDocument()
    expect(within(cards[0]).getByText('Scale covers 0–100 with no gaps · weights total 100% · pass mark starts a letter')).toBeInTheDocument()
    expect(within(cards[1]).getByRole('button', { name: 'Make default' })).toBeInTheDocument()
  })

  it.each([{}, { mode: 'edit', policy: 'p1' }, { mode: 'new' }])('opens no editor and offers nothing to save when the policies could not be read (%o)', (address) => {
    refused = true
    search = address
    wrap(<PoliciesTab />)
    expect(screen.getByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save|new policy/i })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('never says the default grades no classrooms', () => {
    sections.total = 0
    wrap(<PoliciesTab />)
    expect(screen.getByText('Grades every classroom · letter and GPA on a 4.0 scale · every term')).toBeInTheDocument()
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

  it('Make default is one PATCH; the server moves the default', async () => {
    updateService.mockResolvedValue({})
    wrap(<PoliciesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'Make default' }))
    expect(updateService.mock.calls.map((c) => [c[0], c[2]])).toEqual([['p2', { isDefault: true }]])
  })

  it('a Division policy says so on its card', () => {
    const division = { ...standard, schemeType: 'division', divisions: [{ label: 'First', minPercentage: 60 }] }
    standardOverride = division
    wrap(<PoliciesTab />)
    expect(within(screen.getAllByRole('article')[0]).getByText('Grades all 8 classrooms · division by aggregate percent · every term')).toBeInTheDocument()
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

  it('saves the whole policy with its GPA scale and scheme', async () => {
    update.mockResolvedValue({})
    search = { mode: 'edit', policy: 'p1' }
    wrap(<PoliciesTab />)
    await userEvent.click(screen.getByRole('button', { name: 'GPA scale' }))
    await userEvent.click(await screen.findByRole('option', { name: '5.0' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save policy' }))
    expect(update.mock.calls[0][0]).toMatchObject({
      policyId: 'p1',
      data: { policyName: 'Standard grading', gpaScale: '5.0', schemeType: 'letter_gpa', minimumPassingGrade: 35, dropLowestScores: [] },
    })
    expect(update.mock.calls[0][0].data).not.toHaveProperty('divisions')
  })
})
