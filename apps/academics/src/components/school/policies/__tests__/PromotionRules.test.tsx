/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PromotionRules } from '../PromotionRules'

const SCHOOL = '11111111-1111-1111-1111-111111111111'
const perms = { view: true, create: true, edit: true, delete: true }

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useResourcePermissions: () => perms }))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({ ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => ({ options: ['5', '6'].map((g) => ({ value: g, label: g })), isLoading: false, source: 'enabledGradeLevels' }),
}))

const apiGet = vi.fn()
const apiPost = vi.fn()
const apiPatch = vi.fn()
const apiDelete = vi.fn()
vi.mock('../../../../lib/api', () => ({
  api: {},
  apiGet: (...a: unknown[]) => apiGet(...a),
  apiPost: (...a: unknown[]) => apiPost(...a),
  apiPatch: (...a: unknown[]) => apiPatch(...a),
  apiPut: vi.fn(),
  apiDelete: (...a: unknown[]) => apiDelete(...a),
}))

const envelope = (status: number, message: string, code?: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, errorCode: 'ERR', ...(code && { code }), message } } })

const rule = (over: Record<string, unknown> = {}) => ({
  ruleId: '22222222-2222-2222-2222-222222222222',
  schoolId: SCHOOL,
  tenantId: 't',
  gradeLevel: '6',
  archetypeId: 'PABSON',
  passingThresholdPct: 40,
  minAttendancePct: 75,
  subjectsRequired: [],
  archetypeDefaulted: false,
  isActive: true,
  createdAt: '2026-05-01',
  updatedAt: '2026-05-01',
  ...over,
})

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PromotionRules schoolId={SCHOOL} /></QueryClientProvider>)

beforeEach(() => {
  ;[apiGet, apiPost, apiPatch, apiDelete].forEach((f) => f.mockReset())
  Object.assign(perms, { view: true, create: true, edit: true, delete: true })
})

describe('PromotionRules', () => {
  it('lists every grade, with its own rule or the archetype default, reading without seeding', async () => {
    apiGet.mockResolvedValue([rule()])
    wrap()
    const six = await screen.findByRole('listitem', { name: 'Grade 6' })
    expect(within(six).getByText('Pass 40%')).toBeInTheDocument()
    expect(within(six).getByText('Own rule')).toBeInTheDocument()
    const five = screen.getByRole('listitem', { name: 'Grade 5' })
    expect(within(five).getByText('Pass 35%')).toBeInTheDocument()
    expect(within(five).getByText('Attendance 80%')).toBeInTheDocument()
    expect(within(five).getByText('Default')).toBeInTheDocument()
    expect(apiGet).toHaveBeenCalledWith('/academics/promotion-rules', { schoolId: SCHOOL })
  })

  it('creates a rule for a grade on the default, with the archetype', async () => {
    apiGet.mockResolvedValue([])
    apiPost.mockResolvedValue(rule({ gradeLevel: '5' }))
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit the rule for Grade 5' }))
    const pass = screen.getByRole('spinbutton', { name: /Pass mark/ })
    await userEvent.clear(pass)
    await userEvent.type(pass, '45')
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }))
    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith('/academics/promotion-rules', {
        schoolId: SCHOOL, gradeLevel: '5', archetypeId: 'PABSON', passingThresholdPct: 45, minAttendancePct: 80, subjectsRequired: [],
      }),
    )
  })

  it('patches only the changed value of an existing rule', async () => {
    apiGet.mockResolvedValue([rule()])
    apiPatch.mockResolvedValue(rule({ minAttendancePct: 70 }))
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit the rule for Grade 6' }))
    const attendance = screen.getByRole('spinbutton', { name: /Attendance minimum/ })
    await userEvent.clear(attendance)
    await userEvent.type(attendance, '70')
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }))
    await waitFor(() => expect(apiPatch).toHaveBeenCalledWith(`/academics/promotion-rules/${rule().ruleId}?schoolId=${SCHOOL}`, { minAttendancePct: 70 }))
  })

  it('blocks a value outside 0–100', async () => {
    apiGet.mockResolvedValue([rule()])
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit the rule for Grade 6' }))
    const pass = screen.getByRole('spinbutton', { name: /Pass mark/ })
    await userEvent.clear(pass)
    await userEvent.type(pass, '120')
    expect(screen.getByRole('button', { name: 'Save rule' })).toBeDisabled()
  })

  it('explains a conflict when the grade got a rule meanwhile', async () => {
    apiGet.mockResolvedValue([])
    apiPost.mockRejectedValue(envelope(409, 'Active PromotionRule already exists'))
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit the rule for Grade 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }))
    expect(await screen.findByText('This rule changed meanwhile. We reloaded it; check it and try again.')).toBeInTheDocument()
  })

  it('confirms before a grade goes back to the default', async () => {
    apiGet.mockResolvedValue([rule()])
    apiDelete.mockResolvedValue(undefined)
    wrap()
    await userEvent.click(await screen.findByRole('button', { name: 'Use the default for Grade 6' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText(/Promotion then uses the default: pass 35%, attendance 80%/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Use default' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith(`/academics/promotion-rules/${rule().ruleId}?schoolId=${SCHOOL}`))
  })

  it('hides edits a role cannot make', async () => {
    Object.assign(perms, { create: false, edit: false, delete: false })
    apiGet.mockResolvedValue([rule()])
    wrap()
    await screen.findByRole('listitem', { name: 'Grade 6' })
    expect(screen.queryByRole('button', { name: /Edit the rule/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Use the default/ })).not.toBeInTheDocument()
  })

  it('shows a role message when the read is refused', async () => {
    apiGet.mockRejectedValue(envelope(403, 'Forbidden', 'FORBIDDEN'))
    wrap()
    expect(await screen.findByText("Your role can't see promotion rules.")).toBeInTheDocument()
  })
})
