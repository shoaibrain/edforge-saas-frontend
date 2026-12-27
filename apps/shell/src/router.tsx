/**
 * Shell Router Configuration
 * 
 * TanStack Router setup following the monolith pattern.
 * Uses proper layout routes with Outlet for nested routing.
 */

import { Suspense, useState, useCallback, useEffect } from 'react'
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  Navigate,
  redirect,
  useNavigate, useRouter,
  useRouterState,
  type AnyRoute,
} from '@tanstack/react-router'
import { legacyPaths, legacyTarget } from './router/legacy-redirects'
import { ShellToaster } from './components/layout/ShellToaster'
import { MotionConfig } from 'framer-motion'
import { defaultTransition } from '@edforge/ui/motion'
import { ShellProvider, useShell } from './lib/shell-context'
import { isTransportCrew } from './lib/shell-people'
import { LoadingScreen } from './components/layout/LoadingScreen'
import { ModuleLoading } from './components/layout/ModuleLoading'
import { AppStartLoader, isAppStarting, settleAppStart } from './components/layout/AppStartLoader'
import { NotFound } from './components/layout/NotFound'
import { placePage } from './components/layout/PlacePage'
import { todayRedirect, v2FrameOn, v2Role } from './config/nav-v2'
import { RouteErrorBoundary } from './components/RouteErrorBoundary'
import { RoutePending } from './components/RoutePending'
import { AccessFallback } from './components/layout/AccessFallback'
import { RequirePermission } from './components/secure/RequirePermission'
// Pages
import { LoginPage } from './components/layout/LoginPage'
import { useThemeStore } from './stores/theme.store'
import { useAuthStore } from './stores/auth.store'
import { useRenewPush } from './lib/push-renew'
import { useAppStore } from './stores/app.store'
import { phonePersona, phoneRedirect } from './lib/phone-persona'
import { isAuthenticated } from '@edforge/auth'
import { loadNamespaces, loadSettingsWords, useLocaleEffect } from '@edforge/i18n'
import { useOnboardingRequired } from './hooks/useOnboardingRequired'
import { useInAppLinks } from './hooks/useInAppLinks'
import { useSessionLifecycle } from './hooks/useSessionLifecycle'
import { usePresenceHeartbeat } from './hooks/usePresence'
import { LOADING_DELAY_MS, useBreakpoint } from '@edforge/ui'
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
const ForgotPasswordPage = lazyRouteComponent(() => import('./components/layout/ForgotPasswordPage'), 'ForgotPasswordPage')
const PublicLayout = lazyRouteComponent(() => import('./components/public/PublicLayout'), 'PublicLayout')
const PrivacyPage = lazyRouteComponent(() => import('./components/public/pages/PrivacyPage'))
const VerifyPaperRoute = lazyRouteComponent(() => import('./components/public/verify/VerifyPaperRoute'))
const TermsPage = lazyRouteComponent(() => import('./components/public/pages/TermsPage'))
const SecurityLandingPage = lazyRouteComponent(() => import('./components/public/pages/SecurityPage'))
const HomePage = lazyRouteComponent(() => import('./pages/HomePage'))
const MissingBoarders = lazy(() => import('./components/today/MissingBoarders'))
const ChildBusPage = lazyRouteComponent(() => import('./pages/family/ChildBusPage'))
const SchoolsPage = lazyRouteComponent(() => import('./pages/SchoolsPage'))
/** A page that shows the words Settings keeps out of the first load. */
const withSettingsWords = <T,>(load: () => Promise<T>) => () => loadSettingsWords().then(load)

const SettingsPage = lazyRouteComponent(withSettingsWords(() => import('./pages/SettingsPage')))
const AccountPage = lazyRouteComponent(() => import('./pages/settings/account'))
const SecurityPage = lazyRouteComponent(() => import('./pages/settings/security'))
const PreferencesPage = lazyRouteComponent(() => import('./pages/settings/preferences-route'))
const WorkspaceSettingsPage = lazyRouteComponent(() => import('./pages/settings/workspace'))
const SchoolLegacyLink = lazyRouteComponent(() => import('./pages/settings/school/legacy-link'))
const SchoolOverviewPage = lazyRouteComponent(() => import('./pages/settings/school/overview'))
const SetupHubPage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('scheduling', 'calendar').then(() => import('./pages/academics-setup/hub'))))
const SchoolYearPlannerPage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('calendar', 'scheduling').then(() => import('./pages/academics-setup/year/route'))))
const GradesAndClassesPage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/classes'))))
const SchoolDayPage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/day'))))
const SchoolRoomsPage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/rooms'))))
const SchoolTimetablePage = lazyRouteComponent(withSettingsWords(() => loadNamespaces('scheduling').then(() => import('./pages/academics-setup/timetable'))))
const SchoolCreatePage = lazyRouteComponent(withSettingsWords(() => import('./pages/settings/school-create')))
const RolesPage = lazyRouteComponent(withSettingsWords(() => import('./pages/people/roles')))
const OrganizationSettingsPage = lazyRouteComponent(() => import('./pages/settings/organization'))
const EducationOrgDetailPage = lazyRouteComponent(() => import('./pages/settings/education-org-detail'))
const UsersAccessPage = lazyRouteComponent(withSettingsWords(() => import('./pages/people/access')))
const AuditTrailPage = lazyRouteComponent(() => import('./pages/settings/audit'))
const StudentPortalLayout = lazyRouteComponent(() => import('./pages/student-portal/StudentPortalLayout'))
const FamilyClassroomPage = lazyRouteComponent(() => import('./pages/portal-shared/FamilyClassroomPage'))
const StudentHomePage = lazyRouteComponent(() => import('./pages/student-portal/StudentHomePage'))
const FamilyExamPage = lazyRouteComponent(() => import('./pages/portal-shared/FamilyExamPage'))
const ParentScoresPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentScoresPage'))
function ParentGradesOrScores() {
  const view = useRouterState({ select: (state) => (state.location.search as { view?: string }).view })
  return view === 'scores' ? <ParentScoresPage /> : <ParentGradesPage />
}
const ParentPortalLayout = lazyRouteComponent(() => import('./pages/parent-portal/ParentPortalLayout'))
const ParentOverviewPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentOverviewPage'))
const ParentGradesPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentGradesPage'))
const ParentAttendancePage = lazyRouteComponent(() => import('./pages/parent-portal/ParentAttendancePage'))
const ParentChildPage = lazyRouteComponent(() => import('./pages/parent-portal/ParentChildPage'))
const NoteLinkPage = lazyRouteComponent(() => import('./pages/parent-portal/NoteLinkPage'))
const ParentSchedulePage = lazyRouteComponent(() => import('./pages/parent-portal/ParentSchedulePage'))
// Payment pages speak the payments namespace, fetched with the page (#711 PR-6).
const FeePaymentPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/parent-portal/FeePaymentPage')))
const PaymentCallbackPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/payments/callback')))
// Development builds only (S2-09): in production `import.meta.env.DEV` is false at build time,
// so the page and its chunk never reach the bundle and no route is registered.
const DesignSystemDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/design-system')) : null
const StatesDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/states')) : null
// In the e2e build too, like the golden pages: table-sticky.spec drives its long list in the full suite.
const TableDevPage =
  import.meta.env.DEV || import.meta.env.VITE_COGNITO_DOMAIN === 'e2e.auth.local' ? lazyRouteComponent(() => import('./pages/dev/table')) : null
const StreamKitDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/stream')) : null
const FreshDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/fresh')) : null
const AttendanceDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/attendance')) : null
const TwoPersonRequestDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/request')) : null
const ImportKitDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/import')) : null
const SchoolPaperDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/paper')) : null
const StatusWordDevPage = import.meta.env.DEV ? lazyRouteComponent(() => import('./pages/dev/status-word')) : null
// S1 golden pages: pages/_golden/<name>/index.tsx, found by GoldenPage itself. Also in the e2e build
// (its sign-in is the fake e2e pool, so no real user ever reaches them), where the design gate scores
// a kit's golden capture against its frame.
const GoldenDevPage =
  import.meta.env.DEV || import.meta.env.VITE_COGNITO_DOMAIN === 'e2e.auth.local' ? lazyRouteComponent(() => import('./pages/_golden/GoldenPage')) : null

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
  useEffect(() => {
    // Re-apply the stored theme once on mount so the document matches it.
    const { theme, setTheme } = useThemeStore.getState()
    setTheme(theme)
  }, [])

  return null
}

// ============================================================================
// ROOT LAYOUT
// ============================================================================

function RootLayout() {
  // Sync <html lang> attribute and Devanagari font loading with i18n locale
  useLocaleEffect()

  // M-4: one Reduce Motion switch for every Framer Motion animation in every module.
  return (
    <MotionConfig reducedMotion="user" transition={defaultTransition}>
      <ShellProvider>
        <ThemeSync />
        <ShellToaster />
        <Suspense fallback={isAppStarting() ? <AppStartLoader /> : <LoadingScreen />}>
          <Outlet />
        </Suspense>
      </ShellProvider>
    </MotionConfig>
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
  const router = useRouter()
  useInAppLinks(useCallback((href: string) => router.history.push(href), [router]))

  // Register + heartbeat the caller's session (SR.1/SR.3) while authenticated.
  useSessionLifecycle()
  usePresenceHeartbeat(isAuthenticated)
  useSignInLanguage()
  const userId = useAuthStore((s) => s.user?.id)
  useRenewPush(isAuthenticated && !isAuthLoading && !isBootstrapping ? userId : undefined)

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

// A printed paper's QR code opens this: public, outside every layout.
const verifyPaperRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verify/$token',
  component: VerifyPaperRoute,
  errorComponent: PublicErrorBoundary,
})

// A school's public inquiry link: outside the app frame, no sign-in.
const publicInquiryRoute = createRoute({
  getParentRoute: () => rootRoute,
  // The approved route (`/inquire/$schoolSlug`); what stands there is the school's link token.
  path: '/inquire/$token',
  component: lazyRouteComponent(() => import('./pages/inquiry/InquiryPage')),
  errorComponent: PublicErrorBoundary,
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

const ChildLeave = lazy(() => import('./pages/v2/leave/ChildLeave'))
const ChildResidence = lazy(() => import('./pages/v2/residence/ChildResidence'))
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

const TodayPlace = placePage('today', HomePage)

// A parent's Today is another page on uat (config/nav-v2), so /home sends them there.
const homeRedirect = (user: Parameters<typeof v2Role>[0], schoolId: Parameters<typeof v2Role>[1]) =>
  todayRedirect(v2FrameOn() ? v2Role(user, schoolId) : null)

function HomeRoute() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { leave, residence } = homeRoute.useSearch()
  const navigate = useNavigate()
  // A parent answers a child's ask to go home here (today/child-residence).
  if (residence !== undefined && v2FrameOn()) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <ChildResidence childId={residence} />
      </Suspense>
    )
  }
  // A parent asks for a child's leave here (place today/ask-child-leave).
  if (leave !== undefined && v2FrameOn()) {
    return (
      <Suspense fallback={<LoadingScreen />}>
        <ChildLeave childId={leave || undefined} onChild={(id) => void navigate({ to: '/home', search: { leave: id }, replace: true })} />
      </Suspense>
    )
  }
  const to = homeRedirect(user, schoolId)
  if (to) return <Navigate to={to} replace />
  return (
    <>
      <Suspense fallback={null}>
        <MissingBoarders />
      </Suspense>
      <TodayPlace />
    </>
  )
}

const homeRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/home',
  validateSearch: (search: Record<string, unknown>): { leave?: string; residence?: string } => ({
    ...(typeof search.leave === 'string' && { leave: search.leave }),
    ...(typeof search.residence === 'string' && { residence: search.residence }),
  }),
  // Someone sent elsewhere never sees a Today page, so none is fetched for them.
  component: Object.assign(HomeRoute, {
    preload: async () => {
      if (!homeRedirect(useAuthStore.getState().user, useAppStore.getState().activeSchoolId)) await TodayPlace.preload?.()
    },
  }),
})

const childBusRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/home/bus/$studentId',
  component: ChildBusPage,
  // "Someone else collects" is drawn as a sheet over this address.
  validateSearch: (search: Record<string, unknown>): { collect?: boolean } => (search.collect ? { collect: true } : {}),
})

const schoolsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/schools',
  component: SchoolsPage,
})

const devRoutes = [
  ...(AttendanceDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/attendance', component: AttendanceDevPage })] : []),
  ...(DesignSystemDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/design-system', component: DesignSystemDevPage })] : []),
  ...(FreshDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/fresh', component: FreshDevPage })] : []),
  ...(GoldenDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/golden/$name', component: GoldenDevPage })] : []),
  ...(ImportKitDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/import', component: ImportKitDevPage })] : []),
  ...(SchoolPaperDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/paper', component: SchoolPaperDevPage })] : []),
  ...(StatesDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/states', component: StatesDevPage })] : []),
  ...(StatusWordDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/status-word', component: StatusWordDevPage })] : []),
  ...(StreamKitDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/stream', component: StreamKitDevPage })] : []),
  // FS-13: the Students fixture through the table kit, held next to the review's Students table.
  ...(TableDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/table', component: TableDevPage })] : []),
  ...(TwoPersonRequestDevPage ? [createRoute({ getParentRoute: () => protectedRoute, path: '/dev/request', component: TwoPersonRequestDevPage })] : []),
]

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
  validateSearch: (search: Record<string, unknown>): { view?: 'student-photos' | 'transport-rules' } => (search.view === 'student-photos' ? { view: 'student-photos' } : {}),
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
  validateSearch: (search: Record<string, unknown>): { view?: 'topics' | 'notifications' } => (search.view === 'topics' || search.view === 'notifications' ? { view: search.view } : {}),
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
// The design's Timetable place (pages/v2/timetable).
const timetablePlaceRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/timetable',
  component: placePage('timetable', NotFound),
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
// The one exception: a student's record, which a family opens for their own. The server answers for whose.
const STUDENT_RECORD = /^\/academics\/students\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i

function AcademicsRemote() {
  const record = useRouterState({ select: (s) => STUDENT_RECORD.test(s.location.pathname) })
  return (
    <RequirePermission action="view" resource={record ? 'students' : 'staff'} fallback={<AccessFallback area="academics" />}>
      <Suspense fallback={<LoadingScreen />}>
        <AcademicsModule />
      </Suspense>
    </RequirePermission>
  )
}

const academicsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/$', // Splat route
  errorComponent: RouteErrorBoundary,
  component: AcademicsRemote,
})

// Today's absence notes is a shell page on the v2 design; roles without it keep the academics module's answer.
const absenceNotesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/absence-notes',
  component: placePage('absence-notes', AcademicsRemote),
})

// One classroom, one address: staff get the academics app, a family gets its own view of the class.
const academicsClassroomRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/classrooms/$sectionId',
  errorComponent: RouteErrorBoundary,
  component: () => (
    <RequirePermission action="view" resource="staff" fallback={<FamilyClassroomPage />}>
      <Suspense fallback={<LoadingScreen />}>
        <AcademicsModule />
      </Suspense>
    </RequirePermission>
  ),
})

// One student's record, one address: staff get the academics app, a parent their own child's page.
const academicsStudentRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/students/$studentId',
  errorComponent: RouteErrorBoundary,
  component: () => (
    <RequirePermission action="view" resource="staff" fallback={<ParentChildPage />}>
      <Suspense fallback={<LoadingScreen />}>
        <AcademicsModule />
      </Suspense>
    </RequirePermission>
  ),
})

// One exam address: staff get the exam; a student gets their own scores (design academics-exams-my-scores).
const academicsExamRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/exams/$examId',
  errorComponent: RouteErrorBoundary,
  component: () => (
    <RequirePermission action="view" resource="staff" fallback={<FamilyExamPage />}>
      <Suspense fallback={<LoadingScreen />}>
        <AcademicsModule />
      </Suspense>
    </RequirePermission>
  ),
})

// What a health room or incident alert links to.
const incidentNoteRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/incidents/$noteId',
  component: NoteLinkPage,
})
const healthNoteRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/health-room/$noteId',
  component: NoteLinkPage,
})

// The school calendar (#717 CA-01): a shell page every module links to.
const calendarRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/calendar',
  component: placePage('calendar', CalendarRoute),
  validateSearch: validateCalendarSearch,
})

// Messages (design v2): every role writes and reads here.
const messagesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/messages',
  component: placePage('messages', NotFound),
  validateSearch: (search: Record<string, unknown>): { view?: string; c?: string; about?: string } => ({
    ...(typeof search.view === 'string' ? { view: search.view } : {}),
    ...(typeof search.c === 'string' ? { c: search.c } : {}),
    ...(typeof search.about === 'string' ? { about: search.about } : {}),
  }),
})

// The design's address for a parent's Fees. A role with no v2 page goes to the old one's address.
const OldFees = () => <Navigate to="/parent-portal/fees" replace />
const feesRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/fees',
  component: placePage('family-fees', OldFees),
  errorComponent: RouteErrorBoundary,
})

// Finance is staff-only (FIN-1.11): the sidebar already hides it from other
// roles, and this stops a typed /finance URL from loading the module for them.
// On a phone an accountant's Finance overview is their Today (#765).
function FinanceRemote() {
  const layout = useBreakpoint()
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const to = layout === 'phone' ? phoneRedirect(pathname, phonePersona(user, schoolId)) : null
  if (to) return <Navigate to={to} replace />
  return (
    <RequirePermission action="view" resource="billing" fallback={<AccessFallback area="finance" />}>
      <Suspense fallback={<ModuleLoading moduleId="finance" />}>
        <FinanceModule />
      </Suspense>
    </RequirePermission>
  )
}

const financeRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/finance/$',
  errorComponent: RouteErrorBoundary,
  component: FinanceRemote,
})

// ============================================================================
// PEOPLE ROUTES
// ============================================================================

// People is staff-only (PB-edforge-002 AC-4): mirrors the sidebar staff:view
// permission so Parent and Student roles cannot load /people/* by URL.
const CREW_PAGES = ['/people/transport/drive', '/people/transport/trip']

function PeopleRemote() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const module = (
    <Suspense fallback={<LoadingScreen />}>
      <PeopleModule />
    </Suspense>
  )
  // Bus crew hold no staff rights, only their own bus's trip, which the server binds to them.
  if (CREW_PAGES.includes(pathname) && isTransportCrew(user, schoolId)) return module
  return (
    <RequirePermission action="view" resource="staff" fallback={<AccessFallback area="people" />}>
      {module}
    </RequirePermission>
  )
}

const peopleRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/people/$',
  errorComponent: RouteErrorBoundary,
  component: PeopleRemote,
})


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
  errorComponent: RouteErrorBoundary,
})

// "Your scores" moved to its place in the design, /academics/exams/$examId.
const studentPortalGradesRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/grades',
  beforeLoad: () => {
    throw redirect({ to: '/academics/exams/$examId', params: { examId: 'mine' }, replace: true })
  },
})

const studentPortalAttendanceRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/attendance',
  beforeLoad: () => {
    throw redirect({ to: '/student-portal', replace: true })
  },
})

const studentPortalScheduleRoute = createRoute({
  getParentRoute: () => studentPortalRoute,
  path: '/schedule',
  beforeLoad: () => {
    throw redirect({ to: '/student-portal', replace: true })
  },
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
  errorComponent: RouteErrorBoundary,
})

// The child's scores are a view of the grades address: ?view=scores.
const parentPortalGradesRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/grades',
  component: ParentGradesOrScores,
  errorComponent: RouteErrorBoundary,
})

const parentPortalAttendanceRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/attendance',
  component: ParentAttendancePage,
  errorComponent: RouteErrorBoundary,
})

const parentPortalScheduleRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/schedule',
  component: ParentSchedulePage,
  errorComponent: RouteErrorBoundary,
})

const parentPortalFeesRoute = createRoute({
  getParentRoute: () => parentPortalRoute,
  path: '/fees',
  component: placePage('family-fees', FeePaymentPage),
  errorComponent: RouteErrorBoundary,
})


// ============================================================================
// PAYMENT ROUTES (callback + receipt)
// ============================================================================

const paymentCallbackRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/payments/callback',
  component: PaymentCallbackPage,
  errorComponent: RouteErrorBoundary,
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
  verifyPaperRoute,
  onboardingRoute,
  publicInquiryRoute,
  publicRoute.addChildren([
    privacyRoute,
    termsRoute,
    securityLandingRoute,
  ]),
  protectedRoute.addChildren([
    homeRoute,
    childBusRoute,
    schoolsRoute,
    ...devRoutes,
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
    timetablePlaceRoute,
    academicsRoomsRoute,
    academicsSetupRoute,
    academicsYearRoute,
    academicsClassroomRoute,
    academicsStudentRoute,
    incidentNoteRoute,
    healthNoteRoute,
    academicsExamRoute,
    absenceNotesRoute,
    academicsRoute,
    calendarRoute,
    messagesRoute,
    feesRoute,
    financeRoute,
    ...shellLegacyRoutes,
    peopleRoute,
    paymentCallbackRoute,
    studentPortalRoute.addChildren([
      studentPortalIndexRoute,
      studentPortalGradesRoute,
      studentPortalAttendanceRoute,
      studentPortalScheduleRoute,
    ]),
    parentPortalRoute.addChildren([
      parentPortalIndexRoute,
      parentPortalGradesRoute,
      parentPortalAttendanceRoute,
      parentPortalScheduleRoute,
      parentPortalFeesRoute,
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
  // M-14: the previous page stays while the next one loads; after 400ms its skeleton shows.
  defaultPendingMs: LOADING_DELAY_MS,
  defaultPendingComponent: RoutePending,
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
