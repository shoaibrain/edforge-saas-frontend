/**
 * OnboardingPage — Full-screen onboarding flow for new tenant admins.
 * Mounted at /onboarding (child of rootRoute, NOT protectedRoute).
 * No AppShell wrapper — this is a standalone experience.
 */

import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { onboardingSessionKey } from '@edforge/config/user-storage'
import { useShell } from '../lib/shell-context'
import { AppStartLoader } from '../components/layout/AppStartLoader'
import { OnboardingFlow } from '../components/onboarding/OnboardingFlow'

function hasSession(tenantId: string): boolean {
  try {
    return sessionStorage.getItem(onboardingSessionKey(tenantId)) !== null
  } catch {
    return false
  }
}

export default function OnboardingPage() {
  const { user, isLoading, workspaceSettings, workspaceSettingsError, onboardingCompletedAt, workspaceConfirmedAt } = useShell()
  const navigate = useNavigate()
  const [started, setStarted] = useState(false)

  const ready = !isLoading && (workspaceSettings !== null || Boolean(workspaceSettingsError))
  const isAdmin = user?.globalRole === 'TenantAdmin'
  // A confirmed workspace with no completion is a school set up before this wizard,
  // unless this tab is part-way through it.
  const done = Boolean(onboardingCompletedAt) || (Boolean(workspaceConfirmedAt) && !hasSession(user?.tenantId ?? ''))

  // Decided once, on arrival: the wizard's own saves set both timestamps.
  if (!started && ready && isAdmin && !done) setStarted(true)

  const leave = !started && ready && (!isAdmin || done)

  useEffect(() => {
    if (leave) navigate({ to: '/home', replace: true })
  }, [leave, navigate])

  return started ? <OnboardingFlow /> : <AppStartLoader />
}
