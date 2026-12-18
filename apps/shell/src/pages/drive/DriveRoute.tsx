import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useShell } from '../../lib/shell-context'
import { useAuthStore } from '../../stores/auth.store'
import { AppStartLoader } from '../../components/layout/AppStartLoader'
import { DrivePage } from './DrivePage'

/** The driver's page stands outside the app shell: no dock, no sidebar, only the trip. */
export default function DriveRoute() {
  const { isBootstrapping, isAuthenticated } = useShell()
  const isAuthLoading = useAuthStore((s) => s.isLoading)
  const navigate = useNavigate()

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) navigate({ to: '/login', replace: true })
  }, [isAuthLoading, isAuthenticated, navigate])

  if (isBootstrapping) return <AppStartLoader />
  return <DrivePage />
}
