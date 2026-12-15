import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup, fireEvent, within } from '@testing-library/react'
import type { GuardianDto } from '@aibrains/shared-types'
import { GuardianCell } from './GuardianCell'

const g = (over: Partial<GuardianDto>): GuardianDto => ({
  relationship: 'father',
  firstName: 'Ram',
  lastName: 'Sah',
  isPrimary: false,
  hasPortalAccess: false,
  canPickup: true,
  ...over,
})

describe('GuardianCell', () => {
  afterEach(() => cleanup())

  it('shows the empty state when there are no guardians', () => {
    expect(render(<GuardianCell guardians={[]} />).container.textContent).toContain('No guardian on file')
    cleanup()
    expect(render(<GuardianCell guardians={undefined} />).container.textContent).toContain('No guardian on file')
  })

  it('summarizes the primary guardian first regardless of input order', () => {
    const { getByRole } = render(
      <GuardianCell
        guardians={[
          g({ firstName: 'Gita', relationship: 'mother', isPrimary: false }),
          g({ firstName: 'Mohan', relationship: 'father', isPrimary: true }),
        ]}
      />,
    )
    // The trigger's accessible name names the primary (Mohan), not Gita.
    expect(getByRole('button').getAttribute('aria-label')).toContain('primary Mohan')
  })

  it('renders a +N overflow chip past three guardians', () => {
    const { container } = render(
      <GuardianCell
        guardians={[g({ firstName: 'A' }), g({ firstName: 'B' }), g({ firstName: 'C' }), g({ firstName: 'D' }), g({ firstName: 'E' })]}
      />,
    )
    expect(container.textContent).toContain('+2')
  })

  it('opens a popover listing every guardian with relationship + badges', () => {
    const { getByRole } = render(
      <GuardianCell
        guardians={[
          g({ firstName: 'Mohan', relationship: 'father', isPrimary: true, hasPortalAccess: true }),
          g({ firstName: 'Gita', relationship: 'mother' }),
        ]}
      />,
    )
    fireEvent.click(getByRole('button'))
    const dialog = getByRole('dialog')
    expect(within(dialog).getByText('Mohan Sah')).toBeTruthy()
    expect(within(dialog).getByText('Gita Sah')).toBeTruthy()
    // Each guardian's relationship is surfaced (not just Primary/Pickup badges).
    expect(within(dialog).getByText('Father')).toBeTruthy()
    expect(within(dialog).getByText('Mother')).toBeTruthy()
    expect(within(dialog).getAllByText(/Primary|Portal|Pickup/i).length).toBeGreaterThan(0)
  })

  it('maps the "guardian" relationship to "Legal Guardian"', () => {
    const { getByRole } = render(
      <GuardianCell guardians={[g({ firstName: 'Ram', relationship: 'guardian', isPrimary: true })]} />,
    )
    fireEvent.click(getByRole('button'))
    expect(within(getByRole('dialog')).getByText('Legal Guardian')).toBeTruthy()
  })

  it('uses the illustrated avatar component when guardianId is a UUID (#1145)', () => {
    const { container } = render(
      <GuardianCell
        guardians={[
          g({
            guardianId: '11111111-1111-4111-8111-111111111111',
            firstName: 'Sita',
            lastName: 'Sharma',
            isPrimary: true,
          }),
        ]}
      />,
    )
    const img = container.querySelector('img')
    expect(img).toBeTruthy()
    expect(img?.getAttribute('src')).toMatch(/^\/avatar\/v1\/lorelei\//)
  })
})

