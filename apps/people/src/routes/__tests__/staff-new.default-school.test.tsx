/** S-4: the add staff wizard opens with the school the user is working in as the primary school. */
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const wizardProps = vi.hoisted(() => ({ current: undefined as Record<string, unknown> | undefined }))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../../stores/app.store', () => ({ useActiveSchoolId: () => 'school-1' }))
vi.mock('../../components/staff', () => ({
  StaffWizard: (props: Record<string, unknown>) => {
    wizardProps.current = props
    return null
  },
}))

import StaffNewPage from '../staff/new'

describe('Add staff', () => {
  it('starts with the current school as the primary school', () => {
    render(<StaffNewPage />)
    expect(wizardProps.current?.initialSchoolId).toBe('school-1')
  })
})
