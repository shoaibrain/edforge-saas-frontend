/**
 * Shell Router Configuration
 * 
 * TanStack Router setup following the monolith pattern.
 * Uses proper layout routes with Outlet for nested routing.
 */

import { Suspense, useState, useEffect } from 'react'
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  Navigate,
  redirect,
  useNavigate,
  useRouterState,
  type AnyRoute,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { legacyPaths, legacyTarget } from './router/legacy-redirects'
import { Toaster } from 'sonner'
import { ShellProvider, useShell } from './lib/shell-context'
import { LoadingScreen } from './components/layout/LoadingScreen'
import { ModuleLoading } from './components/layout/ModuleLoading'
import { AppStartLoader, endAppStart, isAppStarting, settleAppStart } from './components/layout/AppStartLoader'
import { NotFound } from './components/layout/NotFound'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { AccessFallback } from './components/layout/AccessFallback'
import { RequirePermission } from './components/secure/RequirePermission'
// Pages
import { LoginPage } from './components/layout/LoginPage'
import { ForgotPasswordPage } from './components/layout/ForgotPasswordPage'
import { useThemeStore } from './stores/theme.store'
import { useAuthStore } from './stores/auth.store'
import { useAppStore } from './stores/app.store'
import { useShellLayout } from './hooks/useShellLayout'
import { phonePersona, uprightPhoneRedirect } from './lib/phone-persona'
import { isAuthenticated } from '@edforge/auth'
import { loadNamespaces, useLocaleEffect, useTranslation } from '@edforge/i18n'
import { useOnboardingRequired } from './hooks/useOnboardingRequired'
import { useSessionLifecycle } from './hooks/useSessionLifecycle'
import { usePresenceHeartbeat } from './hooks/usePresence'
import { toasterPlacement } from './lib/toaster'
import { useBreakpoint } from '@edforge/ui'
import { useSignInLanguage } from './hooks/useLanguagePreference'

import { PublicErrorBoundary } from './components/public/PublicErrorBoundary'
import { validateAccessSearch } from './lib/users-access'
import { validateAuditSearch } from './lib/audit-trail'
import { validateYearSearch } from './pages/academics-setup/year/search'
import { validateClassesSearch } from './pages/academics-setup/classes/search'
import { validateDaySearch } from './pages/academics-setup/day/search'
import { validateCalendarSearch } from './lib/calendar/search'
import { CalendarRoute } from './pages/calendar/CalendarRoute'
import React, { lazy } from 'react'
import { handleChunkLoadError } from './lib/chunk-error-handler'
import { loadAppModule, type AppModuleName } from './lib/app-modules'
import { onNavigateApp } from '@edforge/config/school-context-channel'
import { keepAccountTripOn } from '@edforge/config/account-sheet'

// Only /login and /forgot-password are in the entry chunk; every other page
// loads on demand so the sign-in page's critical path stays small.
const AppShell = lazy(() => import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })))
const PublicLayout = lazyRouteComponent(() => import('./components/public/PublicLayout'), 'PublicLayout')
const PrivacyPage = lazyRouteComponent(() => import('./components/public/pages/PrivacyPage'))
const TermsPage = lazyRouteComponent(() => import('./components/public/pages/TermsPage'))
const SecurityLandingPage = lazyRouteComponent(() => import('./components/public/pages/SecurityPage'))
const HomePage = lazyRouteComponent(() => import('./pages/HomePage'))
const SchoolsPage = lazyRouteComponent(() => import('./pages/SchoolsPage'))
const SettingsPage = lazyRouteComponent(() => import('./pages/SettingsPage'))
const AccountPage = lazyRouteComponent(() => import('./pages/settings/account'))
const SecurityPage = lazyRouteComponent(() => import('./pages/settings/security'))
const PreferencesPage = lazyRouteComponent(() => import('./pages/settings/preferences'))
const WorkspaceSettingsPage = lazyRouteComponent(() => import('./pages/settings/workspace'))
const SchoolLegacyLink = lazyRouteComponent(() => import('./pages/settings/school/legacy-link'))
const SchoolOverviewPage = lazyRouteComponent(() => import('./pages/settings/school/overview'))
const SetupHubPage = lazyRouteComponent(() => loadNamespaces('scheduling', 'calendar').then(() => import('./pages/academics-setup/hub')))
const SchoolYearPlannerPage = lazyRouteComponent(() => loadNamespaces('calendar', 'scheduling').then(() => import('./pages/academics-setup/year')))
const GradesAndClassesPage = lazyRouteComponent(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/classes')))
const SchoolDayPage = lazyRouteComponent(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/day')))
const SchoolRoomsPage = lazyRouteComponent(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/rooms')))
const SchoolTimetablePage = lazyRouteComponent(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/timetable')))
const SchoolCreatePage = lazyRouteComponent(() => import('./pages/settings/school-create'))
const RolesPage = lazyRouteComponent(() => import('./pages/people/roles'))
const OrganizationSettingsPage = lazyRouteComponent(() => import('./pages/settings/organization'))
const EducationOrgDetailPage = lazyRouteComponent(() => import('./pages/settings/education-org-detail'))
const UsersAccessPage = lazyRouteComponent(() => import('./pages/people/access'))
const AuditTrailPage = lazyRouteComponent(() => import('./pages/settings/audit'))
const StudentPortalLayout = lazyRouteComponent(() => import('./pages/student-portal/StudentPortalLayout'))
const StudentGradesPage = lazyRouteComponent(() => import('./pages/student-portal/StudentGradesPage'))
const StudentAttendancePage = lazyRouteComponent(() => import('./pages/student-portal/StudentAttendancePage'))
const StudentSchedulePage = lazyRouteComponent(() => import('./pages/student-portal/StudentSchedulePage'))
const StudentHomePage = lazyRouteComponent(() => import('./pages/student-portal/StudentHomePage'))
const ParentPortalLayout = lazyRouteComponent(() => import('./pages/parent-portal/ParentPortalLayout'))
const ParentOverviewPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentOverviewPage'))
const ParentGradesPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentGradesPage'))
const ParentAttendancePage = lazyRouteComponent(() => import('./pages/parent-portal/ParentAttendancePage'))
const ParentSchedulePage = lazyRouteComponent(() => import('./pages/parent-portal/ParentSchedulePage'))
const ParentClassroomPage = lazyRouteComponent(() => import('./pages/portal-shared/FamilyClassroomPage'), 'ParentClassroomPage')
const StudentClassroomPage = lazyRouteComponent(() => import('./pages/portal-shared/FamilyClassroomPage'), 'StudentClassroomPage')
// Payment pages speak the payments namespace, fetched with the page (#711 PR-6).
const FeePaymentPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/parent-portal/FeePaymentPage')))
const PaymentCallbackPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/payments/callback')))
// Development builds only (S2-09): in production `import.meta.env.DEV` is false at build time,
// so the page and its chunk never reach the bundle and no route is registered.
const DesignSystemDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/design-system')) : null
const TableDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/table')) : null
const StreamKitDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/stream')) : null
const FreshDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/fresh')) : null
const TwoPersonRequestDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/request')) : null
const ImportKitDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/import')) : null
const SchoolPaperDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/paper')) : null
const StatusWordDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/status-word')) : null

async function loadModuleWithRetry(name: AppModuleName, maxRetries = 1): Promise<{ default: React.ComponentType }> {
  let lastError: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await loadAppModule(name)
    } catch (error) {
      lastError = error
      if (attempt < maxRetries) {
        console.warn(`[modules] Retrying ${name} (${maxRetries - attempt} retries left)...`)
        await new Promise((r) => setTimeout(r, 1000))
      }
    }
  }
  // If reload was initiated, return a never-resolving promise so Suspense
  // keeps showing the loading screen instead of flashing an error UI.
  if (handleChunkLoadError(lastError)) {
    return new Promise(() => {})
  }
  throw lastError
}

// Each module's strings load alongside its chunks, so its first render has them (#711 PR-6).
const AcademicsModule = React.lazy(() =>
  Promise.all([loadModuleWithRetry('academics'), loadNamespaces('academics')]).then(([module]) => module),
)
const FinanceModule = React.lazy(() =>
  Promise.all([loadModuleWithRetry('finance'), loadNamespaces('payments')]).then(([module]) => module),
)
const PeopleModule = React.lazy(() =>
  Promise.all([loadModuleWithRetry('people'), loadNamespaces('people')]).then(([module]) => module),
)

// ============================================================================
// THEME SYNC COMPONENT
// ============================================================================

function ThemeSync() {
  const { theme, setTheme } = useThemeStore()

  useEffect(() => {
    // Re-apply theme on mount to ensure it's synced
    setTheme(theme)
  }, [])

  return null
}

// ============================================================================
// TOASTER
// ============================================================================

/**
 * The app's one toaster, at the top so a toast never covers a Save button or
 * a drawer's footer: top right on a tablet or desktop, top centre on a phone
 * (`toasterPlacement`, #976 QA P2).
 */
function ShellToaster() {
  const placement = toasterPlacement(useBreakpoint())
  return <Toaster {...placement} richColors closeButton toastOptions={{ duration: 4000, className: 'font-sans' }} />
}

// ============================================================================
// ROOT LAYOUT
// ============================================================================

function RootLayout() {
  // Sync <html lang> attribute and Devanagari font loading with i18n locale
  useLocaleEffect()

  return (
    <ShellProvider>
      <ThemeSync />
      <ShellToaster />
      <Suspense fallback={isAppStarting() ? <AppStartLoader /> : <LoadingScreen />}>
        <Outlet />
      </Suspense>
    </ShellProvider>
  )
}

// ============================================================================
// PROTECTED LAYOUT
// ============================================================================

function ProtectedLayout() {
  const { isBootstrapping, isAuthenticated } = useShell()
  const isAuthLoading = useAuthStore((s) => s.isLoading)
  const { onboardingRequired, isLoading: onboardingLoading } = useOnboardingRequired()
  const navigate = useNavigate()

  // Register + heartbeat the caller's session (SR.1/SR.3) while authenticated.
  useSessionLifecycle()
  usePresenceHeartbeat(isAuthenticated)
  useSignInLanguage()

  // The persisted isAuthenticated:true passes beforeLoad at t0;
  // if the async Cognito check then fails, this is the recovery path.
  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      navigate({ to: '/login', replace: true })
    }
  }, [isAuthLoading, isAuthenticated, navigate])

  useEffect(() => {
    if (!onboardingLoading && onboardingRequired) {
      navigate({ to: '/onboarding', replace: true })
    }
  }, [onboardingRequired, onboardingLoading, navigate])

  // Hold the branded loader until identity, assignments, and the active
  // school are resolved — role/school-derived UI (Sidebar, Header,
  // dashboards) must never paint with unresolved context.
  if (isBootstrapping || onboardingLoading || onboardingRequired) {
    return <AppStartLoader />
  }

  return (
    <Suspense fallback={<AppStartLoader />}>
      <AppShell>
        <Outlet />
      </AppShell>
    </Suspense>
  )
}

// ============================================================================
// ROOT ROUTE
// ============================================================================

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
})

// ============================================================================
// LOGIN ROUTE
// ============================================================================

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
})

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
})

// ============================================================================
// OAUTH CALLBACK HANDLER
// Detects OAuth params and waits for Amplify to process them
// ============================================================================

function hasOAuthParams(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return params.has('code') || params.has('error')
}

function OAuthCallbackHandler() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(true)

  useEffect(() => {
    const processCallback = async () => {
      // Check for OAuth error from Cognito
      const params = new URLSearchParams(window.location.search)
      const oauthError = params.get('error')
      if (oauthError) {
        console.error('[OAuth] Error from Cognito:', oauthError)
        setError(`Authentication error: ${oauthError}`)
        setIsProcessing(false)
        setTimeout(() => navigate({ to: '/login', replace: true }), 2000)
        return
      }

      try {
        console.log('[OAuth] Processing callback, waiting for Amplify...')

        // Wait for Amplify to process the OAuth callback
        // This may take a moment as it exchanges the code for tokens
        const maxAttempts = 20
        let attempt = 0

        while (attempt < maxAttempts) {
          const authenticated = await isAuthenticated()
          if (authenticated) {
            console.log('[OAuth] Authentication successful, initializing store...')
            // Initialize auth store with user data
            await useAuthStore.getState().initializeAuth()

            // Clear the URL params and navigate to home
            window.history.replaceState({}, '', '/home')
            navigate({ to: '/home', replace: true })
            return
          }
          // Wait and retry - Amplify needs time to exchange the code
          await new Promise(resolve => setTimeout(resolve, 300))
          attempt++
        }

        // Auth failed after retries
        console.error('[OAuth] Authentication timed out after', maxAttempts, 'attempts')
        setError('Authentication timed out. Please try again.')
        setIsProcessing(false)
        setTimeout(() => navigate({ to: '/login', replace: true }), 2000)
      } catch (err) {
        console.error('[OAuth] Error:', err)
        setError(err instanceof Error ? err.message : 'Authentication failed')
        setIsProcessing(false)
        setTimeout(() => navigate({ to: '/login', replace: true }), 2000)
      }
    }

    processCallback()
  }, [navigate])

  return <AppStartLoader caption={error || (isProcessing ? 'Completing sign in…' : undefined)} />
}

// ============================================================================
// INDEX ROUTE - Handles OAuth callback OR redirects based on auth state
// ============================================================================

function IndexPage() {
  const navigate = useNavigate()
  const isAuthenticatedState = useAuthStore((s) => s.isAuthenticated)
  const isLoading = useAuthStore((s) => s.isLoading)
  const user = useAuthStore((s) => s.user)

  // Check for OAuth params (do not use early return before hooks)
  const isOAuthCallback = hasOAuthParams()

  useEffect(() => {
    // Don't redirect if we are processing OAuth callback or still loading
    if (isOAuthCallback || isLoading) {
      return
    }

    if (isAuthenticatedState && user) {
      navigate({ to: '/home', replace: true })
    } else if (!isAuthenticatedState) {
      navigate({ to: '/login', replace: true })
    }
  }, [isAuthenticatedState, isLoading, user, navigate, isOAuthCallback])

  if (isOAuthCallback) {
    return <OAuthCallbackHandler />
  }

  return isAuthenticatedState ? <AppStartLoader /> : <LoadingScreen />
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: IndexPage,
})

// ============================================================================
// PUBLIC ROUTES - legal pages linked from the sign-in footer
// ============================================================================

const publicRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_public',
  component: PublicLayout,
  errorComponent: PublicErrorBoundary,
})

const privacyRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/privacy',
  component: PrivacyPage,
})

const termsRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/terms',
  component: TermsPage,
})

const securityLandingRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/security',
  component: SecurityLandingPage,
})

// Keep the /auth/callback route as a fallback
const authCallbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/callback',
  component: OAuthCallbackHandler,
})

// ============================================================================
// ONBOARDING ROUTE — child of rootRoute (no AppShell wrapper)
// ============================================================================

const OnboardingPage = lazy(() => import('./pages/OnboardingPage'))

const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/onboarding',
  beforeLoad: async () => {
    // Same auth guard as protectedRoute
    const initialState = useAuthStore.getState()

    if (initialState.isLoading) {
      await new Promise<void>((resolve) => {
        const unsubscribe = useAuthStore.subscribe((currentState: { isLoading: boolean }) => {
          if (!currentState.isLoading) {
            unsubscribe()
            resolve()
          }
        })
        setTimeout(() => {
          unsubscribe()
          resolve()
        }, 10000)
      })
    }

    const state = useAuthStore.getState()
    if (!state.isAuthenticated || !state.user) {
      throw redirect({ to: '/login' })
    }
  },
  component: () => (
    <Suspense fallback={<AppStartLoader />}>
      <OnboardingPage />
    </Suspense>
  ),
})

// ============================================================================
// PROTECTED ROUTE - Wraps all authenticated routes
// ============================================================================

const protectedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_protected',
  beforeLoad: async () => {
    const initialState = useAuthStore.getState()

    // If auth is still loading, wait for it to complete
    if (initialState.isLoading) {
      await new Promise<void>((resolve) => {
        const unsubscribe = useAuthStore.subscribe((currentState: { isLoading: boolean }) => {
          if (!currentState.isLoading) {
            unsubscribe()
            resolve()
          }
        })
        // Timeout after 10 seconds to prevent infinite wait
        setTimeout(() => {
          unsubscribe()
          resolve()
        }, 10000)
      })
    }

    // Re-check after loading completes
    const state = useAuthStore.getState()

    if (!state.isAuthenticated || !state.user) {
      throw redirect({ to: '/login' })
    }
  },
  component: ProtectedLayout,
})


// ============================================================================
// HOME ROUTE
// ============================================================================

const homeRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/home',
  component: HomePage,
})

const schoolsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/schools',
  component: SchoolsPage,
})

const devRoutes = [
  ...(DesignSystemDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/design-system', component: DesignSystemDevPage })] : []),
  // FS-13: the Students fixture through the table kit, held next to the review's Students table.
  ...(TableDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/table', component: TableDevPage })] : []),
  ...(FreshDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/fresh', component: FreshDevPage })] : []),
  ...(TwoPersonRequestDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/request', component: TwoPersonRequestDevPage })] : []),
  ...(SchoolPaperDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/paper', component: SchoolPaperDevPage })] : []),
  ...(StatusWordDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/status-word', component: StatusWordDevPage })] : []),
]
const importKitDevRoutes = ImportKitDevPage
  ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/import', component: ImportKitDevPage })]
  : []
const streamKitDevRoutes = StreamKitDevPage
  ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/stream', component: StreamKitDevPage })]
  : []

// ============================================================================
// SETTINGS ROUTES
// ============================================================================

const settingsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/settings',
  component: SettingsPage,
  beforeLoad: ({ location }) => {
    // Old `/settings?tab=` links (legacy table, S2-01); a child page's own path never matches.
    const hit = legacyTarget(location.pathname, (location.search ?? {}) as Record<string, unknown>)
    if (hit) throw redirect({ to: hit.to as never, search: hit.search as never, hash: hit.hash, replace: true })
  },
})

const settingsIndexRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/',
  component: () => null, // SettingsPage renders the phone list or opens Your profile
})

const settingsAccountRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/account',
  component: AccountPage,
})

const settingsPreferencesRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/preferences',
  component: PreferencesPage,
  // Phones push the notification topics as their own screen (G2).
  validateSearch: (search: Record<string, unknown>): { view?: 'topics' } => (search.view === 'topics' ? { view: 'topics' } : {}),
})

const settingsSecurityRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/security',
  component: SecurityPage,
})

const settingsWorkspaceRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/workspace',
  component: WorkspaceSettingsPage,
})

const settingsAuditRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/audit',
  beforeLoad: () => {
    throw redirect({ to: '/settings/organization/access', search: { tab: 'activity' } as never, replace: true })
  },
  component: AuditTrailPage,
  validateSearch: validateAuditSearch,
})

const AuthDebugPage = import.meta.env.DEV ? lazy(() => import('./pages/settings/auth-debug')) : null

const settingsAuthDebugRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/auth-debug',
  beforeLoad: () => {
    if (!AuthDebugPage) {
      throw redirect({ to: '/settings' })
    }
  },
  component: () =>
    AuthDebugPage ? (
      <Suspense fallback={<LoadingScreen />}>
        <AuthDebugPage />
      </Suspense>
    ) : null,
})

const settingsOrganizationRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization',
  component: OrganizationSettingsPage,
})

// Organization-wide access (S2-14, R4-2): moved here from People; /people/access and /people/roles are legacy entries.
const settingsOrgAccessRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/access',
  component: UsersAccessPage,
  validateSearch: validateAccessSearch,
})
const settingsOrgRolesRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/roles',
  beforeLoad: () => {
    throw redirect({ to: '/settings/organization/access', search: { tab: 'roles' } as never, replace: true })
  },
  component: RolesPage,
})

const settingsEdOrgDetailRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/$orgType/$orgId',
  component: EducationOrgDetailPage,
})

// "This school": one School profile (C-04) on the school picked in the header; its old area pages are legacy entries.
const settingsSchoolRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/school',
  component: SchoolOverviewPage,
  // ?edit=tax opens the receipt details with PAN focused (Needs your attention, #1068).
  validateSearch: (search: Record<string, unknown>): { edit?: 'tax' } => (search.edit === 'tax' ? { edit: 'tax' } : {}),
})

// Old school links: switch the header to $schoolId, then the page that replaced the tab.
const settingsOrgSchoolDetailRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/schools/$schoolId',
  component: SchoolLegacyLink,
  validateSearch: (search: Record<string, unknown>) => ({
    tab: (search.tab as string | undefined),
  }),
})

// New: School creation under organization hierarchy
const settingsOrgSchoolCreateRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/schools/new',
  component: SchoolCreatePage,
  validateSearch: (search: Record<string, unknown>) => ({
    leaId: search.leaId as string | undefined,
  }),
})


// ============================================================================
// REMOTE MODULE ERROR COMPONENT
// ============================================================================

function RemoteModuleError({ error, reset }: ErrorComponentProps) {
  useEffect(endAppStart, [])
  const isDeploymentError = error && (
    error.name === 'ChunkLoadError' ||
    error.message.toLowerCase().includes('loading chunk') ||
    error.message.includes("Unexpected token '<'")
  )

  return (
    <div className="min-h-96 flex items-center justify-center p-6">
      <div className="max-w-lg w-full text-center">
        <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-danger-bg)/0.18)] flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-[rgb(var(--state-danger-fg))]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182M2.985 19.644l3.181-3.183" />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">
          {isDeploymentError ? 'New version available' : 'Something went wrong'}
        </h2>
        <p className="text-sm text-[rgb(var(--text-secondary))] mb-6">
          {isDeploymentError
            ? 'A new version of EdForge has been deployed. Please reload the page to get the latest version.'
            : 'We encountered an unexpected error loading this module.'}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => window.location.reload()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgb(var(--action-primary-bg))] hover:bg-[rgb(var(--action-primary-bg))]  dark:hover:bg-[rgb(var(--action-primary-bg-hover))] text-[rgb(var(--action-primary-fg))] font-medium text-sm transition-colors"
          >
            Reload Page
          </button>
          {!isDeploymentError && (
            <button
              onClick={reset}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgb(var(--background-tertiary))] hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] font-medium text-sm border border-[rgb(var(--border-primary))] transition-colors"
            >
              Try Again
            </button>
          )}
          <a
            href="/home"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgb(var(--background-tertiary))] hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] font-medium text-sm border border-[rgb(var(--border-primary))] transition-colors"
          >
            Go Home
          </a>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// ACADEMICS ROUTES
// ============================================================================

// Shell pages inside the module areas (#711 PR-5). Static paths outrank the
// remotes' splats (as /people/new already does); each page gates itself
// (settings:school for Setup).
const academicsSetupRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/academics/setup', component: SetupHubPage })
const academicsRoomsRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/academics/setup/rooms', component: SchoolRoomsPage })
const academicsClassesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/classes',
  component: GradesAndClassesPage,
  validateSearch: validateClassesSearch,
})
const academicsDayRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/day',
  component: SchoolDayPage,
  validateSearch: validateDaySearch,
})
const academicsTimetableRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/timetable',
  component: SchoolTimetablePage,
  validateSearch: (search: Record<string, unknown>): { date?: string } =>
    typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date) ? { date: search.date } : {},
})
const academicsYearRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/year',
  component: SchoolYearPlannerPage,
  validateSearch: validateYearSearch,
})

// Academics is staff-only (PB-edforge-002 AC-4): Parent and Student hold
// students:view for their own portals, so gate on staff:view to block direct
// URL navigation to /academics/* without flashing protected UI.
export function AcademicsRemote() {
  return (
    <RequirePermission action="view" resource="staff" fallback={<AccessFallback />}>
      <Suspense fallback={<LoadingScreen />}>
        <AcademicsModule />
      </Suspense>
    </RequirePermission>
  )
}

const academicsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/$', // Splat route
  errorComponent: RemoteModuleError,
  component: AcademicsRemote,
})

// The school calendar (#717 CA-01): a shell page every module links to.
const calendarRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/calendar',
  component: CalendarRoute,
  validateSearch: validateCalendarSearch,
})

// Finance is staff-only (FIN-1.11): the sidebar already hides it from other
// roles, and this stops a typed /finance URL from loading the module for them.
// On an upright phone an accountant's Finance overview is their Today (#765).
function FinanceRemote() {
  const layout = useShellLayout()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const to = layout === 'phone-portrait' ? uprightPhoneRedirect(pathname, phonePersona(user, schoolId)) : null
  if (to) return <Navigate to={to} replace />
  return (
    <RequirePermission action="view" resource="billing" fallback={<AccessFallback />}>
      <Suspense fallback={<ModuleLoading moduleId="finance" />}>
        <FinanceModule />
      </Suspense>
    </RequirePermission>
  )
}

const financeRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/finance/$',
  errorComponent: RemoteModuleError,
  component: FinanceRemote,
})

// ============================================================================
// PEOPLE ROUTES
// ============================================================================

// People is staff-only (PB-edforge-002 AC-4): mirrors the sidebar staff:view
// permission so Parent and Student roles cannot load /people/* by URL.
const peopleRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/people/$',
  errorComponent: RemoteModuleError,
  component: () => (
    <RequirePermission action="view" resource="staff" fallback={<AccessFallback />}>
      <Suspense fallback={<LoadingScreen />}>
        <PeopleModule />
      </Suspense>
    </RequirePermission>
  ),
})


// ============================================================================
// PORTAL ERROR COMPONENT
// ============================================================================

function PortalPageError({ error, reset }: ErrorComponentProps) {
  useEffect(endAppStart, [])
  const { t } = useTranslation('errors')

  return (
    <div className="min-h-96 flex items-center justify-center p-6">
      <div className="max-w-lg w-full text-center">
        <div className="w-16 h-16 rounded-2xl bg-[rgb(var(--state-danger-bg)/0.18)] flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-[rgb(var(--state-danger-fg))]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
          </svg>
        </div>
        <h2 className="text-xl font-semibold text-[rgb(var(--text-primary))] mb-2">
          {t('generic')}
        </h2>
        <p className="text-sm text-[rgb(var(--text-secondary))] mb-6">
          {t('genericDescription')}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={reset}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgb(var(--action-primary-bg))] hover:bg-[rgb(var(--action-primary-bg))]  dark:hover:bg-[rgb(var(--action-primary-bg-hover))] text-[rgb(var(--action-primary-fg))] font-medium text-sm transition-colors"
          >
            {t('tryAgain', { ns: 'common' })}
          </button>
          <a
            href="/home"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[rgb(var(--background-tertiary))] hover:bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))] font-medium text-sm border border-[rgb(var(--border-primary))] transition-colors"
          >
            {t('goHome', { ns: 'common' })}
          </a>
        </div>
        {import.meta.env.DEV && error && (
          <details className="mt-6 text-left p-4 rounded-xl bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary))]">
            <summary className="text-xs text-[rgb(var(--text-secondary))] cursor-pointer">{t('developerInfo')}</summary>
            <pre className="mt-2 p-3 rounded-lg bg-[rgb(var(--background-secondary))] text-xs text-[rgb(var(--state-danger-fg))] font-mono overflow-x-auto max-h-40">
              {error.message}
              {'\n\n'}
              {error.stack}
            </pre>
          </details>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// PORTAL ROUTES
// ============================================================================

const studentPortalRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/student-portal',
  component: StudentPortalLayout,
})

const studentPortalIndexRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/',
  component: StudentHomePage, // Scope exception §1.0: replaced redirect with home page
  errorComponent: PortalPageError,
})

const studentPortalGradesRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/grades',
  component: StudentGradesPage,
  errorComponent: PortalPageError,
})

const studentPortalAttendanceRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/attendance',
  component: StudentAttendancePage,
  errorComponent: PortalPageError,
})

const studentPortalScheduleRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/schedule',
  component: StudentSchedulePage,
  errorComponent: PortalPageError,
})

// A family reads its class under its own Today (errata E-14); /academics stays staff-only.
const studentPortalClassRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/class/$sectionId',
  component: StudentClassroomPage,
  errorComponent: PortalPageError,
})


const parentPortalRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/parent-portal',
  component: ParentPortalLayout,
})

const parentPortalIndexRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/',
  component: ParentOverviewPage,
  errorComponent: PortalPageError,
})

const parentPortalGradesRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/grades',
  component: ParentGradesPage,
  errorComponent: PortalPageError,
})

const parentPortalAttendanceRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/attendance',
  component: ParentAttendancePage,
  errorComponent: PortalPageError,
})

const parentPortalScheduleRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/schedule',
  component: ParentSchedulePage,
  errorComponent: PortalPageError,
})

const parentPortalClassRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/class/$sectionId',
  component: ParentClassroomPage,
  errorComponent: PortalPageError,
})

const parentPortalFeesRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/fees',
  component: FeePaymentPage,
  errorComponent: PortalPageError,
})


// ============================================================================
// PAYMENT ROUTES (callback + receipt)
// ============================================================================

const paymentCallbackRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/payments/callback',
  component: PaymentCallbackPage,
  errorComponent: PortalPageError,
})

// Sprint M1.5-FU.2 moved the receipt page into Finance MFE at
// `/finance/payments/$paymentId/receipt`. The shell-side route + page +
// component artifacts (paymentReceiptRoute, ReceiptPage,
// PaymentReceiptRouteComponent, the local PaymentReceipt component, and
// the shell-side `usePaymentReceipt` re-export) were left behind by that
// sprint as dead code. Sprint M1.5-FU.7 closeout housekeeping (2026-05-27)
// removes them: anyone navigating to the bare shell path now hits
// MfeNotFoundBoundary (M0.5) cleanly. No prod callers remain — the Finance
// eye-icon and per-row Download both target the in-MFE route.

// ============================================================================
// ROUTE TREE
// ============================================================================

// ============================================================================
// LEGACY URLS (S2-01): one route per old path in router/legacy-redirects.ts.
// Settings paths sit under /settings (as the pages they replaced did); the
// rest are static shell routes, which outrank the modules' splats.
// ============================================================================

function legacyRoute(getParentRoute: () => AnyRoute, path: string) {
  return createRoute({
    getParentRoute,
    path,
    beforeLoad: ({ location, search }) => {
      const hit = legacyTarget(location.pathname, search as Record<string, unknown>)
      if (hit) throw redirect({ to: hit.to as never, search: hit.search as never, hash: hit.hash, replace: true })
    },
  })
}

const settingsLegacyRoutes = legacyPaths()
  .filter((from) => from.startsWith('/settings/'))
  .map((from) => legacyRoute(() => settingsRoute, from.slice('/settings'.length)))

const shellLegacyRoutes = legacyPaths()
  .filter((from) => from !== '/settings' && !from.startsWith('/settings/'))
  .map((from) => legacyRoute(() => protectedRoute, from))

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  forgotPasswordRoute,
  authCallbackRoute,
  onboardingRoute,
  publicRoute.addChildren([
    privacyRoute,
    termsRoute,
    securityLandingRoute,
  ]),
  protectedRoute.addChildren([
    homeRoute,
    schoolsRoute,
    ...devRoutes,
    ...importKitDevRoutes,
    ...streamKitDevRoutes,
    settingsRoute.addChildren([
      settingsIndexRoute,
      settingsAccountRoute,
      settingsPreferencesRoute,
      settingsSecurityRoute,
      settingsWorkspaceRoute,
      settingsOrganizationRoute,
      settingsOrgSchoolDetailRoute,
      settingsSchoolRoute,
      settingsOrgSchoolCreateRoute,
      settingsOrgAccessRoute,
      settingsOrgRolesRoute,
      settingsEdOrgDetailRoute,
      settingsAuditRoute,
      settingsAuthDebugRoute,
      ...settingsLegacyRoutes,
    ]),
    academicsClassesRoute,
    academicsDayRoute,
    academicsTimetableRoute,
    academicsRoomsRoute,
    academicsSetupRoute,
    academicsYearRoute,
    academicsRoute,
    calendarRoute,
    financeRoute,
    ...shellLegacyRoutes,
    peopleRoute,
    paymentCallbackRoute,
    studentPortalRoute.addChildren([
      studentPortalIndexRoute,
      studentPortalGradesRoute,
      studentPortalAttendanceRoute,
      studentPortalScheduleRoute,
      studentPortalClassRoute,
    ]),
    parentPortalRoute.addChildren([
      parentPortalIndexRoute,
      parentPortalGradesRoute,
      parentPortalAttendanceRoute,
      parentPortalScheduleRoute,
      parentPortalFeesRoute,
      parentPortalClassRoute,
    ]),
  ]),
])

// ============================================================================
// CREATE ROUTER
// ============================================================================

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultNotFoundComponent: NotFound,
  // W1: a stale chunk reloads once; anything else gets a real page in both languages.
  defaultErrorComponent: RouteErrorBoundary,
})

// A signed-in cold load keeps the index.html loader up until a route renders
// something other than an app-start loader (the app, sign-in, an error page).
router.subscribe('onRendered', settleAppStart)

// Leaving a setup page the account sheet opened ends its "‹ Account" trip (#760, CA-6).
router.subscribe('onResolved', ({ toLocation }) => keepAccountTripOn(toLocation.pathname))

// A remote leaves its root through the shell's router (#717 rule P10).
onNavigateApp(({ to, replace }) => void router.navigate({ href: to, replace }))

// Type registration for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
