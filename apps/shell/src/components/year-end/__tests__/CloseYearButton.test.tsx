/// <reference types="@testing-library/jest-dom" />
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CloseYearButton } from '../CloseYearButton'

const perms: Record<string, { edit: boolean }> = { grades: { edit: false }, enrollment: { edit: false } }

vi.mock('@edforge/abac', () => ({ useResourcePermissions: (resource: string) => perms[resource] }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string) => (key === 'yearEnd.open' ? 'Close the year' : key) }) }))
vi.mock('../YearEndFlow', () => ({ YearEndFlow: () => null }))

const year = { id: 'y1', name: '2083', status: 'active' }

beforeEach(() => {
  perms.grades.edit = false
  perms.enrollment.edit = false
})

describe('CloseYearButton', () => {
  it('is hidden for a role that can neither promote nor close enrollments', () => {
    render(<CloseYearButton schoolId="s" year={year} years={[year]} calendarSystem="gregorian" />)
    expect(screen.queryByRole('button', { name: 'Close the year' })).not.toBeInTheDocument()
  })

  it('shows for a role that can promote students', () => {
    perms.grades.edit = true
    render(<CloseYearButton schoolId="s" year={year} years={[year]} calendarSystem="gregorian" />)
    expect(screen.getByRole('button', { name: 'Close the year' })).toBeInTheDocument()
  })
})
