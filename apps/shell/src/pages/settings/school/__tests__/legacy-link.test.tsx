/**
 * Old school links (/settings/organization/schools/$id?tab=…, SS14): switch the
 * header to that school and go to the page that replaced the tab; a school the
 * person can't read gets the not-found state and no switch.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { schoolRow } from '@/test/personas'
import { initSchoolPagesI18n } from './school-pages-i18n'

const state = vi.hoisted(() => ({ schoolId: 'school-sm', tab: undefined as string | undefined, active: 'school-gg' }))
const setActiveSchool = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({
  Navigate: ({ to, search, hash }: { to: string; search?: Record<string, string>; hash?: string }) => (
    <p data-testid="to">{`${search ? `${to}?school=${search.school}` : to}${hash ? `#${hash}` : ''}`}</p>
  ),
  useParams: () => ({ schoolId: state.schoolId }),
  useSearch: () => ({ tab: state.tab }),
}))
vi.mock('@/lib/shell-context', () => ({
  useShell: () => ({ availableSchools: [schoolRow('scoggins'), schoolRow('goldenGate')], activeSchoolId: state.active, setActiveSchool }),
}))

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

import SchoolLegacyLink, { schoolPageFor } from '../legacy-link'

beforeAll(initSchoolPagesI18n)
beforeEach(() => {
  vi.clearAllMocks()
  state.schoolId = 'school-sm'
  state.tab = undefined
  state.active = 'school-gg'
})

describe('Old school links', () => {
  it('maps each old tab to its page, and its School profile section', () => {
    expect(schoolPageFor(undefined)).toEqual({ to: '/settings/school' })
    expect(schoolPageFor('config')).toEqual({ to: '/settings/school', hash: 'identity' })
    expect(schoolPageFor('academic-setup')).toEqual({ to: '/academics/setup/year' })
    expect(schoolPageFor('grade-levels')).toEqual({ to: '/academics/setup/classes' })
    expect(schoolPageFor('structure')).toEqual({ to: '/academics/setup/rooms' })
    expect(schoolPageFor('attendance')).toEqual({ to: '/settings/school', hash: 'attendance' })
    expect(schoolPageFor('nonsense')).toEqual({ to: '/settings/school' })
  })

  it('switches the header to the linked school before going on', () => {
    render(<SchoolLegacyLink />)
    expect(setActiveSchool).toHaveBeenCalledWith('school-sm')
    expect(toast).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('to')).not.toBeInTheDocument()
  })

  it('goes to the matching page once the school is active', () => {
    state.active = 'school-sm'
    state.tab = 'grade-levels'
    render(<SchoolLegacyLink />)
    expect(screen.getByTestId('to')).toHaveTextContent('/academics/setup/classes')
    expect(setActiveSchool).not.toHaveBeenCalled()
  })

  it("lands an old attendance tab on the School profile's Attendance rules", () => {
    state.active = 'school-sm'
    state.tab = 'attendance'
    render(<SchoolLegacyLink />)
    expect(screen.getByTestId('to')).toHaveTextContent('/settings/school#attendance')
  })

  it('sends the old audit tab to Activity for that school', () => {
    state.active = 'school-sm'
    state.tab = 'audit-log'
    render(<SchoolLegacyLink />)
    expect(screen.getByTestId('to')).toHaveTextContent('/settings/audit?school=school-sm')
  })

  it('says a school it cannot read was not found, and switches nothing', () => {
    state.schoolId = 'school-elsewhere'
    render(<SchoolLegacyLink />)
    expect(screen.getByText(/couldn't be found/)).toBeInTheDocument()
    expect(setActiveSchool).not.toHaveBeenCalled()
  })
})
