/**
 * `/onboarding`: what a person gets on arrival. A loader while the shell
 * reads, the wizard for an admin who still needs it, and `/home` for everyone else.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { onboardingSessionKey } from '@edforge/config/user-storage'

const state = vi.hoisted(() => ({
  shell: {} as Record<string, unknown>,
  navigate: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate }))
vi.mock('../../lib/shell-context', () => ({ useShell: () => state.shell }))
vi.mock('../../components/layout/AppStartLoader', () => ({ AppStartLoader: () => <p role="status">loading</p> }))
vi.mock('../../components/onboarding/OnboardingFlow', () => ({ OnboardingFlow: () => <h1>onboarding wizard</h1> }))

import OnboardingPage from '../OnboardingPage'

/** A new admin whose reads have all returned, with `over` on top. */
function arrive(over: Record<string, unknown> = {}) {
  state.shell = {
    user: { tenantId: 't1', globalRole: 'TenantAdmin' },
    isLoading: false,
    workspaceSettings: {},
    workspaceSettingsError: false,
    onboardingCompletedAt: null,
    workspaceConfirmedAt: null,
    availableSchools: [],
    schoolsLoaded: true,
    ...over,
  }
  return render(<OnboardingPage />)
}

const HOME = { to: '/home', replace: true }
const wizard = () => screen.queryByRole('heading', { name: 'onboarding wizard' })

afterEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
})

describe('/onboarding', () => {
  it('shows the loader and stays put while the shell is reading', () => {
    arrive({ isLoading: true })
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(wizard()).not.toBeInTheDocument()
    expect(state.navigate).not.toHaveBeenCalled()
  })

  it('shows a new admin the wizard', () => {
    arrive()
    expect(wizard()).toBeInTheDocument()
    expect(state.navigate).not.toHaveBeenCalled()
  })

  it('sends a person who is not an admin home', () => {
    arrive({ user: { tenantId: 't1', globalRole: 'Teacher' } })
    expect(wizard()).not.toBeInTheDocument()
    expect(state.navigate).toHaveBeenCalledWith(HOME)
  })

  it('sends an admin who finished onboarding home', () => {
    arrive({ onboardingCompletedAt: '2026-01-01T00:00:00Z' })
    expect(wizard()).not.toBeInTheDocument()
    expect(state.navigate).toHaveBeenCalledWith(HOME)
  })

  it('does not start the wizard when the settings could not be read', () => {
    arrive({ workspaceSettings: null, workspaceSettingsError: true })
    expect(wizard()).not.toBeInTheDocument()
    expect(state.navigate).toHaveBeenCalledWith(HOME)
  })

  it('keeps a part-way wizard when the settings could not be read', () => {
    sessionStorage.setItem(onboardingSessionKey('t1'), '{}')
    arrive({ workspaceSettings: null, workspaceSettingsError: true })
    expect(wizard()).toBeInTheDocument()
    expect(state.navigate).not.toHaveBeenCalled()
  })

  it('keeps the wizard for a tab that is part-way through it', () => {
    sessionStorage.setItem(onboardingSessionKey('t1'), '{}')
    arrive({ workspaceConfirmedAt: '2026-01-01T00:00:00Z', availableSchools: [{}] })
    expect(wizard()).toBeInTheDocument()
    expect(state.navigate).not.toHaveBeenCalled()
  })
})
