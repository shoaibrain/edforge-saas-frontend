import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../hooks/useGrades', () => ({
  useGradingPolicies: () => ({
    data: [
      { policyId: 'p1', policyName: 'Standard', isActive: true, isDefault: true },
      { policyId: 'p2', policyName: 'Old', isActive: false },
      { policyId: 'p3', policyName: 'Science', isActive: true },
    ],
  }),
}))

import { ExamPolicyField } from '../ExamPolicyField'

const base = { schoolId: 's1', label: 'Grading policy', schoolDefaultLabel: 'School default (Standard)', schoolDefaultHint: 'Used unless you pick another.' }

describe('ExamPolicyField', () => {
  it('lists the school default and active policies, hiding inactive ones', () => {
    render(<ExamPolicyField {...base} value={null} onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: /School default/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Science/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Old/ })).not.toBeInTheDocument()
    // The default policy is the School default pill only, never a second pill by its own name (#1246).
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label') ?? r.closest('label')?.textContent ?? '')).not.toContainEqual(expect.stringMatching(/^Standard/))
    expect(screen.getAllByRole('radio')).toHaveLength(2)
  })

  it('reports a chosen policy id, and null for the school default', async () => {
    const onChange = vi.fn()
    render(<ExamPolicyField {...base} value="p3" onChange={onChange} />)
    expect(screen.getByRole('radio', { name: /Science/ })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: /School default/ }))
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
