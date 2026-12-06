/**
 * Shell Router Configuration
 * 
 * TanStack Router setup following the monolith pattern.
 * Uses proper layout routes with Outlet for nested routing.
 */

import { Suspense, useState, useEffect, useRef } from 'react'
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
  type ErrorComponentProps,
} from '@tanstack/react-router'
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
import { useToastOffset } from './hooks/useToastOffset'
import { useSignInLanguage } from './hooks/useLanguagePreference'

import { PublicErrorBoundary } from './components/landing/PublicErrorBoundary'
import { validateAccessSearch } from './lib/users-access'
import { validateAuditSearch } from './lib/audit-trail'
import { validateYearSearch } from './pages/academics-setup/year/search'
import { validatePeriodsSearch } from './pages/academics-setup/periods/search'
import { validateCalendarSearch } from './lib/calendar/search'
import { CalendarRoute } from './pages/calendar/CalendarRoute'
import { useCalendarFlag } from '@edforge/abac'
import React, { lazy } from 'react'
import { handleChunkLoadError } from './lib/chunk-error-handler'
import { loadAppModule, type AppModuleName } from './lib/app-modules'
import { onNavigateApp } from '@edforge/config/school-context-channel'
import { keepAccountTripOn } from '@edforge/config/account-sheet'

// Only /login and /forgot-password are in the entry chunk; every other page
// loads on demand so the sign-in page's critical path stays small.
const AppShell = lazy(() => import('./components/layout/AppShell').then((m) => ({ default: m.AppShell })))
const LandingPageV2 = lazy(() => import('./components/landing-v2/LandingPageV2').then((m) => ({ default: m.LandingPageV2 })))
const PublicLayout = lazyRouteComponent(() => import('./components/landing/PublicLayout'), 'PublicLayout')
const AboutPage = lazyRouteComponent(() => import('./components/landing/pages/AboutPage'))
const ContactPage = lazyRouteComponent(() => import('./components/landing/pages/ContactPage'))
const PrivacyPage = lazyRouteComponent(() => import('./components/landing/pages/PrivacyPage'))
const TermsPage = lazyRouteComponent(() => import('./components/landing/pages/TermsPage'))
const SecurityLandingPage = lazyRouteComponent(() => import('./components/landing/pages/SecurityPage'))
const AccessibilityPage = lazyRouteComponent(() => import('./components/landing/pages/AccessibilityPage'))
const HomePage = lazyRouteComponent(() => import('./pages/HomePage'))
const SchoolsPage = lazyRouteComponent(() => import('./pages/SchoolsPage'))
const SettingsPage = lazyRouteComponent(() => import('./pages/SettingsPage'))
const AccountPage = lazyRouteComponent(() => import('./pages/settings/account'))
const SecurityPage = lazyRouteComponent(() => import('./pages/settings/security'))
const PreferencesPage = lazyRouteComponent(() => import('./pages/settings/preferences'))
const WorkspaceSettingsPage = lazyRouteComponent(() => import('./pages/settings/workspace'))
const SchoolLegacyLink = lazyRouteComponent(() => import('./pages/settings/school/legacy-link'))
const SchoolOverviewPage = lazyRouteComponent(() => import('./pages/settings/school/overview'))
const SchoolAboutPage = lazyRouteComponent(() => import('./pages/settings/school/about'))
// Behind calendarHomes the old year URLs land on the planner (FL-01); off, this is the old planner.
const SchoolYearPage = lazyRouteComponent(() => import('./pages/academics-setup/year/legacy-redirect'))
const SchoolYearPlannerPage = lazyRouteComponent(() => loadNamespaces('calendar').then(() => import('./pages/academics-setup/year')))
const PeriodsAndBellsPage = lazyRouteComponent(() => loadNamespaces('calendar').then(() => import('./pages/academics-setup/periods')))
const SchoolGradesPage = lazyRouteComponent(() => import('./pages/academics/grades'))
const SchoolRoomsPage = lazyRouteComponent(() => import('./pages/academics/rooms'))
const SchoolAttendancePage = lazyRouteComponent(() => import('./pages/settings/school/attendance'))
const SchoolCreatePage = lazyRouteComponent(() => import('./pages/settings/school-create'))
const RolesPage = lazyRouteComponent(() => import('./pages/people/roles'))
const BrandingSettingsPage = lazyRouteComponent(() => import('./pages/settings/branding'))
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
// Payment pages speak the payments namespace, fetched with the page (#711 PR-6).
const FeePaymentPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/parent-portal/FeePaymentPage')))
const PaymentCallbackPage = lazyRouteComponent(() => loadNamespaces('payments').then(() => import('./pages/payments/callback')))
const DesignSystemDevPage = lazyRouteComponent(() => import('./pages/dev/design-system'))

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

// Analytics is PARKED (adoption dashboard fails with a backend 403). The route
// renders this placeholder instead of loading the module.
// See docs/deferred/parked-mfes.md for the un-park checklist.
function AnalyticsParked() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-sm rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] p-8 text-center">
        <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">
          Analytics is coming soon
        </h2>
        <p className="mt-2 text-sm text-[rgb(var(--text-secondary))]">
          The analytics dashboard is being finalized and is temporarily unavailable.
        </p>
      </div>
    </div>
  )
}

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
 * The app's one toaster. On a phone held upright its toasts sit above the
 * dock or the screen's bottom bar, never over them (#756 SH-6).
 */
function ShellToaster() {
  const box = useRef<HTMLDivElement>(null)
  const offset = useToastOffset(box)
  return (
    <div ref={box} className="contents">
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{ duration: 4000, className: 'font-sans' }}
        offset={offset}
        mobileOffset={offset}
      />
    </div>
  )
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

    // If authenticated, redirect to home. Otherwise show landing page.
    if (isAuthenticatedState && user) {
      navigate({ to: '/home', replace: true })
    }
    // Unauthenticated users see the landing page (no redirect to /login)
  }, [isAuthenticatedState, isLoading, user, navigate, isOAuthCallback])

  if (isOAuthCallback) {
    return <OAuthCallbackHandler />
  }

  // Unauthenticated visitors land on the V2 marketing page.
  if (!isLoading && !isAuthenticatedState) {
    return (
      <Suspense fallback={<LoadingScreen message="Loading..." />}>
        <LandingPageV2 />
      </Suspense>
    )
  }

  return isAuthenticatedState ? <AppStartLoader /> : <LoadingScreen />
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: IndexPage,
})

// ============================================================================
// PUBLIC ROUTES - Landing page sub-pages (about, contact, etc.)
// ============================================================================

const publicRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_public',
  component: PublicLayout,
  errorComponent: PublicErrorBoundary,
})

const aboutRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/about',
  component: AboutPage,
})

const contactRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/contact',
  component: ContactPage,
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

// /legal/accessibility — stub linked from the landing-v2 footer.
// Real copy is a marketing/legal follow-up; the stub exists so the footer
// link resolves without a 404.
const legalAccessibilityRoute = createRoute({
  getParentRoute: () => publicRoute,
  path: '/legal/accessibility',
  component: AccessibilityPage,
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

const devDesignSystemRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/dev/design-system',
  component: DesignSystemDevPage,
})

// ============================================================================
// SETTINGS ROUTES
// ============================================================================

/** Old `/settings?tab=<name>` links (the menu used `?tab=account`) go to the page that replaced the tab. */
const SETTINGS_TAB_PAGES: Record<string, string> = {
  account: '/settings/account',
  profile: '/settings/account',
  preferences: '/settings/preferences',
  notifications: '/settings/preferences',
  security: '/settings/security',
  workspace: '/settings/workspace',
  organization: '/settings/organization',
  branding: '/settings/branding',
  access: '/people/access',
  users: '/people/access',
  people: '/people/access',
  roles: '/people/roles',
  rbac: '/people/roles',
  audit: '/settings/audit',
  activity: '/settings/audit',
}

const settingsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/settings',
  component: SettingsPage,
  beforeLoad: ({ location }) => {
    const { tab, ...rest } = (location.search ?? {}) as Record<string, unknown>
    if (location.pathname.replace(/\/$/, '') === '/settings' && typeof tab === 'string' && Object.hasOwn(SETTINGS_TAB_PAGES, tab)) {
      // Other params (a school, a person) go along; the target page drops what it doesn't read.
      throw redirect({ to: SETTINGS_TAB_PAGES[tab] as never, search: rest as never, replace: true })
    }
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

const settingsNotificationsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/notifications',
  beforeLoad: () => {
    throw redirect({ to: '/settings/preferences' })
  },
})

const settingsGeneralRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/general',
  beforeLoad: () => {
    throw redirect({ to: '/settings/preferences' })
  },
})

const settingsWorkspaceRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/workspace',
  component: WorkspaceSettingsPage,
})

// Pages that moved out of Settings into their modules (#711 PR-5). The old
// URLs redirect for one release, keeping the query (a filter, an open person);
// remove these after the next release.
const MOVED_FROM_SETTINGS = {
  '/access': '/people/access',
  '/roles': '/people/roles',
  '/school/grades': '/academics/setup/grades',
  '/school/rooms': '/academics/setup/rooms',
} as const

const settingsMovedRoutes = Object.entries(MOVED_FROM_SETTINGS).map(([path, to]) =>
  createRoute({
    getParentRoute: () => settingsRoute,
    path,
    beforeLoad: ({ search }) => {
      throw redirect({ to: to as never, search: search as never, replace: true })
    },
  }),
)

const settingsAuditRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/audit',
  component: AuditTrailPage,
  validateSearch: validateAuditSearch,
})

// The old Roles & permissions URL: its Assignments tab is gone (D1); people's roles live in Users & access.
const settingsSecurityPoliciesRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/security-policies',
  beforeLoad: ({ search }) => {
    if ((search as Record<string, unknown>).tab === 'assignments') throw redirect({ to: '/people/access', replace: true })
    throw redirect({ to: '/people/roles', replace: true })
  },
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

// Sprint M2 — Branding read. M3 will extend the same route into a
// read-or-edit toggle UI (no new route, no new page-shell breadcrumb
// breakage). Permission gate lives inside the page (mirrors
// settings/security-policies pattern, not the route `beforeLoad`
// short-circuit pattern used by /notifications).
const settingsBrandingRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/branding',
  component: BrandingSettingsPage,
})

const settingsOrganizationRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization',
  component: OrganizationSettingsPage,
})

const settingsEdOrgDetailRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/$orgType/$orgId',
  component: EducationOrgDetailPage,
})

// "This school" (SS14): one page per area, each on the school picked in the header.
const settingsSchoolRoute = createRoute({ getParentRoute: () => settingsRoute, path: '/school', component: SchoolOverviewPage })
const settingsSchoolAboutRoute = createRoute({ getParentRoute: () => settingsRoute, path: '/school/about', component: SchoolAboutPage })
const settingsSchoolYearRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/school/year',
  component: SchoolYearPage,
  validateSearch: (search: Record<string, unknown>) => ({
    step: typeof search.step === 'string' ? search.step : undefined,
  }),
})
const settingsSchoolAttendanceRoute = createRoute({ getParentRoute: () => settingsRoute, path: '/school/attendance', component: SchoolAttendancePage })

// Old school links: switch the header to $schoolId, then the page that replaced the tab.
const settingsOrgSchoolDetailRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/schools/$schoolId',
  component: SchoolLegacyLink,
  validateSearch: (search: Record<string, unknown>) => ({
    tab: (search.tab as string | undefined),
  }),
})

// The old "School profile" link: the header's school overview.
const settingsOrgSchoolsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/organization/schools',
  beforeLoad: () => {
    throw redirect({ to: '/settings/school', replace: true })
  },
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
// (settings:school for Setup, organization admins for Access).
const academicsGradesRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/academics/setup/grades', component: SchoolGradesPage })
const academicsRoomsRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/academics/setup/rooms', component: SchoolRoomsPage })
const academicsYearRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/year',
  component: SchoolYearPlannerPage,
  validateSearch: validateYearSearch,
})
const academicsPeriodsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/setup/periods',
  component: PeriodsAndBellsPage,
  validateSearch: validatePeriodsSearch,
})
const peopleAccessRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/people/access',
  component: UsersAccessPage,
  validateSearch: validateAccessSearch,
})
const peopleRolesRoute = createRoute({ getParentRoute: () => protectedRoute, path: '/people/roles', component: RolesPage })

// Academics is staff-only (PB-edforge-002 AC-4): Parent and Student hold
// students:view for their own portals, so gate on staff:view to block direct
// URL navigation to /academics/* without flashing protected UI.
function AcademicsRemote() {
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

/** `/academics/calendar` moves to `/calendar` behind FL-01 (plan §3.5); flag off, the remote keeps it. */
function AcademicsCalendar() {
  return useCalendarFlag('calendarHomes') ? <Navigate to="/calendar" replace /> : <AcademicsRemote />
}

const academicsCalendarRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/academics/calendar',
  errorComponent: RemoteModuleError,
  component: AcademicsCalendar,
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

const peopleNewRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/people/new',
  beforeLoad: () => {
    throw redirect({ to: '/academics/$', params: { _splat: 'students/new' } })
  },
})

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

const analyticsRoute = createRoute({
  getParentRoute: () => protectedRoute,
  path: '/analytics/$',
  component: AnalyticsParked,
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
            <summary className="text-xs text-[rgb(var(--text-tertiary))] cursor-pointer">{t('developerInfo')}</summary>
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

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  forgotPasswordRoute,
  authCallbackRoute,
  onboardingRoute,
  publicRoute.addChildren([
    aboutRoute,
    contactRoute,
    privacyRoute,
    termsRoute,
    securityLandingRoute,
    legalAccessibilityRoute,
  ]),
  protectedRoute.addChildren([
    homeRoute,
    schoolsRoute,
    devDesignSystemRoute,
    settingsRoute.addChildren([
      settingsIndexRoute,
      settingsAccountRoute,
      settingsPreferencesRoute,
      settingsSecurityRoute,
      settingsNotificationsRoute,
      settingsGeneralRoute,
      settingsWorkspaceRoute,
      settingsOrganizationRoute,
      settingsOrgSchoolsRoute,
      settingsOrgSchoolDetailRoute,
      settingsSchoolRoute,
      settingsSchoolAboutRoute,
      settingsSchoolYearRoute,
      settingsSchoolAttendanceRoute,
      settingsOrgSchoolCreateRoute,
      settingsEdOrgDetailRoute,
      settingsAuditRoute,
      ...settingsMovedRoutes,
      settingsSecurityPoliciesRoute,
      settingsAuthDebugRoute,
      settingsBrandingRoute,
    ]),
    academicsGradesRoute,
    academicsRoomsRoute,
    academicsYearRoute,
    academicsPeriodsRoute,
    academicsCalendarRoute,
    academicsRoute,
    calendarRoute,
    financeRoute,
    peopleNewRoute,
    peopleAccessRoute,
    peopleRolesRoute,
    peopleRoute,
    analyticsRoute,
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
