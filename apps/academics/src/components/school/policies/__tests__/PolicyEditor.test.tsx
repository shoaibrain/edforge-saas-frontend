/// <reference types="@testing-library/jest-dom" />
/**
 * The grading policy editor's PATCH, mocked at the API boundary: the GPA
 * scale, NG, the Division scheme and its bands round-trip, and a field
 * refusal from a real envelope keeps the editor open.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { toast } from 'sonner'
import { initI18n } from '@edforge/i18n'
import type { GradingPolicyResponse } from '../../../../services/academics.service'
import { PolicyEditor } from '../PolicyEditor'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('../../../../lib/api', () => ({ api: {}, apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

import { apiPatch } from '../../../../lib/api'

const patch = apiPatch as unknown as ReturnType<typeof vi.fn>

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
} as unknown as GradingPolicyResponse

const onDone = vi.fn()
const renderEditor = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <PolicyEditor schoolId="school-1" policy={standard} policies={[standard]} classrooms={8} onDone={onDone} />
    </QueryClientProvider>,
  )

async function makeDivisionPolicy(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'GPA scale' }))
  await user.click(await screen.findByRole('option', { name: '5.0' }))
  await user.click(screen.getByRole('checkbox', { name: /Use NG/ }))
  await user.click(screen.getByRole('radio', { name: /^Division/ }))
  await user.click(screen.getByRole('button', { name: 'Add a division' }))
  await user.click(screen.getByRole('button', { name: 'Add a division' }))
  const labels = screen.getAllByRole('textbox', { name: 'Division' })
  const floors = screen.getAllByRole('spinbutton', { name: '? starts at percent' })
  await user.type(labels[0], 'Second')
  await user.type(floors[0], '45')
  await user.type(labels[1], 'First')
  await user.type(floors[1], '60')
}

// The save hooks word refusals through the shared i18n instance, as the app does.
initI18n()

beforeEach(() => vi.clearAllMocks())

describe('PolicyEditor save', () => {
  it('sends the GPA scale, the NG letter and the Division bands in one PATCH', async () => {
    const user = userEvent.setup()
    patch.mockResolvedValue({ ...standard, gpaScale: '5.0', schemeType: 'division' })
    renderEditor()
    await makeDivisionPolicy(user)
    await user.click(screen.getByRole('button', { name: 'Save policy' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const [url, body] = patch.mock.calls[0]
    expect(url).toBe('/academics/grading-policies/p1?schoolId=school-1')
    expect(body).toMatchObject({
      gpaScale: '5.0',
      schemeType: 'division',
      divisions: [{ label: 'First', minPercentage: 60 }, { label: 'Second', minPercentage: 45 }],
    })
    expect(body.letterGrades.at(-1)).toEqual({ letter: 'NG', minPercentage: 0, maxPercentage: 0, gpaPoints: 0, isPassing: false, isTerminalFail: true })
  })

  it('a Division scheme with no bands goes to the problem instead of saving', async () => {
    const user = userEvent.setup()
    renderEditor()
    await user.click(screen.getByRole('radio', { name: /^Division/ }))
    await user.click(screen.getByRole('button', { name: 'Save policy' }))
    expect(screen.getAllByText('Add at least one division, or grade by letter and GPA.').length).toBeGreaterThan(0)
    expect(patch).not.toHaveBeenCalled()
  })

  it('a field refusal names the field and keeps the editor open', async () => {
    const user = userEvent.setup()
    patch.mockRejectedValue(Object.assign(new Error('Check the grading policy fields'), {
      response: {
        status: 400,
        data: {
          statusCode: 400,
          errorCode: 'BAD_REQUEST',
          code: 'INVALID_GRADING_POLICY_FIELDS',
          message: 'Check the grading policy fields',
          errors: [{ path: ['divisions', 0, 'label'], message: 'Too long', code: 'too_big' }],
          meta: { fields: [{ field: 'divisions.0.label', message: 'Too long' }] },
          timestamp: 't',
          requestId: 'r',
          path: '/academics/grading-policies/p1',
        },
      },
    }))
    renderEditor()
    await makeDivisionPolicy(user)
    await user.click(screen.getByRole('button', { name: 'Save policy' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("These fields can't be saved: divisions.0.label."))
    expect(onDone).not.toHaveBeenCalled()
  })
})
