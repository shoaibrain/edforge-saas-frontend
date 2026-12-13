/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const navigateApp = vi.hoisted(() => vi.fn())
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/config/school-context-channel', () => ({
  getSchoolContext: () => ({ schoolId: 'sch-1', schoolStatus: 'setup' }),
  onSchoolChange: () => () => {},
  navigateApp,
}))

import { AcademicsLayout } from '../AcademicsLayout'

describe('AcademicsLayout', () => {
  it('sends a school in setup to its profile to get it ready, instead of a dead end', () => {
    render(<AcademicsLayout>classes</AcademicsLayout>)
    expect(screen.getByRole('heading', { name: "This school isn't open yet" })).toBeInTheDocument()
    expect(screen.queryByText('classes')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Get the school ready' }))
    expect(navigateApp).toHaveBeenCalledWith('/settings/school')
  })
})
