/** The office staff's way to students and classes, which the new frame gives no place. */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'

const h = vi.hoisted(() => ({ navigate: vi.fn(), role: 'Staff', allowed: new Set<string>() }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => h.navigate }))
vi.mock('@edforge/abac', () => ({ usePermissionCheck: () => ({ resource }: { resource: string }) => h.allowed.has(resource) }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (select: (s: unknown) => unknown) => select({ user: { globalRole: 'User', assignments: { s1: h.role } } }) }))

import { OfficeWays } from '../OfficeWays'

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  h.navigate.mockReset()
  h.role = 'Staff'
  h.allowed = new Set(['students', 'courses'])
})

describe('OfficeWays', () => {
  it('links office staff to Students and Classes', () => {
    render(<OfficeWays schoolId="s1" />)
    expect(screen.getByRole('link', { name: /Students/ })).toHaveAttribute('href', '/academics/students')
    fireEvent.click(screen.getByRole('link', { name: /Classes/ }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/academics/classrooms' })
  })

  it('lists only what the person may open', () => {
    h.allowed = new Set(['students'])
    render(<OfficeWays schoolId="s1" />)
    expect(screen.getByRole('link', { name: /Students/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Classes/ })).toBeNull()
  })

  it('keeps Classes from office staff who may view the timetable but not the courses', () => {
    h.allowed = new Set(['students', 'scheduling'])
    render(<OfficeWays schoolId="s1" />)
    expect(screen.queryByRole('link', { name: /Classes/ })).toBeNull()
  })

  it('draws nothing for a role that has its own places', () => {
    h.role = 'Principal'
    const { container } = render(<OfficeWays schoolId="s1" />)
    expect(container).toBeEmptyDOMElement()
  })
})
