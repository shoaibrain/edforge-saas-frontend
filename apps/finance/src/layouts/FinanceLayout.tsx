/**
 * FinanceLayout
 *
 * Layout wrapper for the Finance module.
 * Includes a React Error Boundary so that rendering failures in any
 * child route are caught gracefully instead of white-screening the app.
 *
 * The Shell's AppShell handles all layout concerns (Header, Sidebar).
 * MFE modules should only render their content.
 */

import { Component, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode, ErrorInfo } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { AlertTriangle, RotateCw, Home, Building2 } from 'lucide-react'
import { onSchoolChange, getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { apiGet } from '@edforge/api-client'
import { currencyEnum } from '@aibrains/shared-types'
import type { Currency } from '@aibrains/shared-types'
import { useAppStore } from '../stores/app.store'
import { FinanceSettingsStatusContext } from './settings-status'
import { registerOfflinePayments } from '../components/billing/take-payment/offline-payments'

// ============================================================================
// FINANCE SETTINGS CONTEXT
// ============================================================================

interface FinanceSettingsContextValue {
  settings: ResolvedSettings
  /**
   * False while the settings are still the SYSTEM_DEFAULTS seed (no shell
   * broadcast received yet and the fallback fetch hasn't settled). Money
   * surfaces gate their formatting on this so real amounts never paint in
   * the fallback currency (the USD→NPR flash).
   */
  isReady: boolean
}

const FinanceSettingsContext = createContext<FinanceSettingsContextValue>({
  settings: SYSTEM_DEFAULTS,
  isReady: false,
})

export function useFinanceSettings(): ResolvedSettings {
  return useContext(FinanceSettingsContext).settings
}

export function useFinanceSettingsReady(): boolean {
  return useContext(FinanceSettingsContext).isReady
}

/**
 * The school's currency for a write, or undefined when it is not known yet
 * (settings still loading, or the school never set one). Undefined means the
 * request leaves `currency` out and the server writes the school's own,
 * refusing with TENANT_CURRENCY_UNKNOWN when it cannot read it either.
 */
export function useSchoolCurrency(): Currency | undefined {
  const { settings, isReady } = useContext(FinanceSettingsContext)
  return schoolCurrencyOf(settings, isReady)
}

export function schoolCurrencyOf(settings: ResolvedSettings, isReady: boolean): Currency | undefined {
  if (!isReady || settings.currencyConfigured !== true) return undefined
  const parsed = currencyEnum.safeParse(settings.currency)
  return parsed.success ? parsed.data : undefined
}

type RegionalSettings = {
  defaultCurrency?: string
  defaultTimezone?: string
  defaultDateFormat?: string
  defaultTimeFormat?: '12h' | '24h'
  defaultCalendarSystem?: 'gregorian' | 'bikram_sambat'
  enableDualDateDisplay?: boolean
  defaultNumberFormat?: 'south_asian' | 'international'
  defaultLocale?: string
  defaultWeekStartsOn?: 'sunday' | 'monday'
}

/** The tenant's regional settings, resolved over the defaults; null when the tenant has none. */
async function loadTenantSettings(): Promise<ResolvedSettings | null> {
  const ws = await apiGet<{ regional?: RegionalSettings }>('/tenants/my/settings')
  const r = ws?.regional
  if (!r) return null
  return {
    currency: r.defaultCurrency || SYSTEM_DEFAULTS.currency,
    currencyConfigured: !!r.defaultCurrency,
    timezone: r.defaultTimezone || SYSTEM_DEFAULTS.timezone,
    dateFormat: r.defaultDateFormat || SYSTEM_DEFAULTS.dateFormat,
    timeFormat: r.defaultTimeFormat || SYSTEM_DEFAULTS.timeFormat,
    calendarSystem: r.defaultCalendarSystem || SYSTEM_DEFAULTS.calendarSystem,
    enableDualDateDisplay: r.enableDualDateDisplay ?? SYSTEM_DEFAULTS.enableDualDateDisplay,
    numberFormat: r.defaultNumberFormat || SYSTEM_DEFAULTS.numberFormat,
    locale: r.defaultLocale || SYSTEM_DEFAULTS.locale,
    weekStartsOn: r.defaultWeekStartsOn || SYSTEM_DEFAULTS.weekStartsOn,
  }
}

// ============================================================================
// ERROR BOUNDARY (must be a class component)
// ============================================================================

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

interface ErrorBoundaryCopy {
  title: string
  description: string
  reload: string
  overview: string
}

class FinanceErrorBoundary extends Component<
  { children: ReactNode; copy: ErrorBoundaryCopy },
  ErrorBoundaryState
> {
  constructor(props: { children: ReactNode; copy: ErrorBoundaryCopy }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[FinanceErrorBoundary] Uncaught rendering error:', error)
    console.error('[FinanceErrorBoundary] Component stack:', info.componentStack)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleGoToOverview = () => {
    this.setState({ hasError: false, error: null })
    navigateApp('/finance')
  }

  render() {
    if (this.state.hasError) {
      const copy = this.props.copy
      return (
        <div className="flex items-center justify-center min-h-[60vh] p-6">
          <div className="w-full max-w-md bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-xl shadow-sm p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-full bg-[rgb(var(--state-danger-bg)/0.18)]  flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-[rgb(var(--state-danger-fg))] dark:text-[rgb(var(--state-danger-fg))]" />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">
                {copy.title}
              </h2>
              <p className="text-sm text-[rgb(var(--text-secondary))] mt-1">
                {copy.description}
              </p>
            </div>

            {this.state.error && (
              <p className="text-xs text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-secondary))] rounded-lg px-3 py-2 font-mono break-all">
                {this.state.error.message}
              </p>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-hover))] transition-colors"
              >
                <RotateCw className="w-4 h-4" />
                {copy.reload}
              </button>
              <button
                onClick={this.handleGoToOverview}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary))] transition-colors"
              >
                <Home className="w-4 h-4" />
                {copy.overview}
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

// ============================================================================
// LAYOUT
// ============================================================================

export function FinanceLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const prevSchoolRef = useRef<string | null>(null)
  const [settings, setSettings] = useState<ResolvedSettings>(() => {
    const initial = getSchoolContext()
    if (initial.resolvedSettings) {
      return initial.resolvedSettings
    }
    return SYSTEM_DEFAULTS
  })
  // Real settings received (broadcast/sync read) or the fallback fetch has
  // settled — money surfaces must not format amounts before this is true,
  // or real numbers paint in the SYSTEM_DEFAULTS currency (the USD flash).
  const [settingsReady, setSettingsReady] = useState<boolean>(
    () => !!getSchoolContext().resolvedSettings
  )
  const [settingsFailed, setSettingsFailed] = useState(false)
  const retrySettings = useCallback(() => {
    setSettingsFailed(false)
    loadTenantSettings()
      .then((resolved) => {
        if (resolved) setSettings(resolved)
      })
      .catch(() => setSettingsFailed(true))
  }, [])

  // Payments taken offline at the counter send as soon as Finance is open (F-5b).
  useEffect(registerOfflinePayments, [])

  // Sync school context and resolved settings from Shell broadcasts.
  // Falls back to a direct API fetch when the synchronous payload has no
  // settings (standalone MFE dev, or shell broadcast not yet fired).
  useEffect(() => {
    const { setActiveSchoolId } = useAppStore.getState()
    const initial = getSchoolContext()
    let cancelled = false
    let fallbackDone = false

    if (initial.schoolId) {
      setActiveSchoolId(initial.schoolId)
      prevSchoolRef.current = initial.schoolId
    }
    if (initial.resolvedSettings) {
      setSettings(initial.resolvedSettings)
      setSettingsReady(true)
    } else {
      // Fetch immediately — the old 500ms grace period just widened the
      // wrong-currency window; a broadcast that arrives first still wins
      // (the listener below marks ready and this result is discarded).
      const fetchFallback = async () => {
        try {
          const resolved = await loadTenantSettings()
          if (cancelled || fallbackDone) return
          if (resolved) setSettings(resolved)
        } catch {
          // Surfaces still render in the defaults, but the failure is kept:
          // the seed's UTC is not the school's time zone.
          if (!cancelled && !fallbackDone) setSettingsFailed(true)
        } finally {
          if (!cancelled) {
            setSettingsReady(true)
          }
        }
      }
      void fetchFallback()
    }

    const unsubscribe = onSchoolChange(({ schoolId, resolvedSettings }) => {
      const prevId = prevSchoolRef.current
      prevSchoolRef.current = schoolId

      setActiveSchoolId(schoolId)

      if (resolvedSettings) {
        setSettings(resolvedSettings)
        setSettingsReady(true)
        setSettingsFailed(false)
        fallbackDone = true
      }

      // On school switch (not initial mount), redirect to module root
      if (prevId && prevId !== schoolId) {
        navigate({ to: '/' })
      }
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [navigate])

  const settingsValue = useMemo(
    () => ({ settings, isReady: settingsReady }),
    [settings, settingsReady]
  )
  const statusValue = useMemo(
    () => ({ failed: settingsFailed, retry: retrySettings }),
    [settingsFailed, retrySettings]
  )

  // Check if a school is available — no school means tenant hasn't set up org yet
  const { activeSchoolId } = useAppStore()
  const schoolContext = getSchoolContext()
  const hasSchool = activeSchoolId || schoolContext.schoolId

  if (!hasSchool) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-6">
        <div className="w-full max-w-md bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary))] rounded-xl shadow-sm p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-[rgb(var(--state-info-bg)/0.18)]  flex items-center justify-center">
            <Building2 className="w-6 h-6 text-[rgb(var(--action-secondary-fg))] " />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">
              {t('financeLayout.noSchools.title')}
            </h2>
            <p className="text-sm text-[rgb(var(--text-secondary))] mt-1">
              {t('financeLayout.noSchools.description')}
            </p>
          </div>
          <button
            onClick={() => navigateApp('/settings')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-hover))] transition-colors"
          >
            {t('financeLayout.noSchools.goToSettings')}
          </button>
        </div>
      </div>
    )
  }

  // Shell's AppShell provides the layout (Header + Sidebar)
  // This module just renders its content, wrapped in an error boundary
  return (
    <FinanceSettingsContext.Provider value={settingsValue}>
      <FinanceSettingsStatusContext.Provider value={statusValue}>
        <FinanceErrorBoundary
          copy={{
            title: t('financeLayout.error.title'),
            description: t('financeLayout.error.description'),
            reload: t('financeLayout.error.reload'),
            overview: t('financeLayout.error.overview'),
          }}
        >
          {settingsFailed && (
            <div
              role="alert"
              className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] px-4 py-2.5 text-sm text-[rgb(var(--state-warning-fg))]"
            >
              <span>{t('financeLayout.settingsFailed.message')}</span>
              <button
                type="button"
                onClick={retrySettings}
                className="inline-flex flex-none items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium underline-offset-4 hover:underline"
              >
                <RotateCw className="h-3.5 w-3.5" />
                {t('financeLayout.settingsFailed.retry')}
              </button>
            </div>
          )}
          {children}
        </FinanceErrorBoundary>
      </FinanceSettingsStatusContext.Provider>
    </FinanceSettingsContext.Provider>
  )
}
