/**
 * Account "to check" signals for Home's attention corner (#711 PR-4) — moved
 * off the old Settings pulse: invitations that expired (organization admins)
 * and the viewer's own two-step sign-in being off. Both reads wait for the
 * browser to go idle, so they never compete with the KPIs on first paint.
 */
import { useEffect, useState } from 'react'
import type { Signal } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useAuthStore } from '../stores/auth.store'
import { useAccountCensus } from './useUsers'
import { isTotpOn, useMfaPreference } from './useMfa'

function useAfterIdle(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => setReady(true))
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => setReady(true), 1)
    return () => window.clearTimeout(id)
  }, [])
  return ready
}

export function useAccessSignals(navigate: (href: string) => void): Signal[] {
  return useAccessChecks(navigate).signals
}

/** The signals and whether both reads have answered, for lists that render once (L-10). */
export function useAccessChecks(navigate: (href: string) => void): { signals: Signal[]; settled: boolean } {
  const { t, i18n } = useTranslation('dashboard')
  const isAdmin = useAuthStore((s) => s.user?.globalRole === 'TenantAdmin')
  const ready = useAfterIdle()
  const census = useAccountCensus(isAdmin && ready)
  const mfa = useMfaPreference(ready)

  const signals: Signal[] = []
  const expired = census.kind === 'counted' ? census.counts.expired : 0
  if (isAdmin && expired > 0) {
    signals.push({
      id: 'access.invites-expired',
      severity: 'warn',
      domain: t('homeV2.headerZone.domains.access'),
      title: t('homeV2.alerts.invitesExpired', { count: expired, n: localDigits(expired, i18n.language) }),
      description: t('homeV2.alerts.invitesExpiredSub'),
      fix: { label: t('homeV2.alerts.reviewInvites'), onAction: () => navigate('/settings/organization/access?account=expired') },
    })
  }
  // Only a known "off" counts: an unread sign-in state shows nothing.
  if (mfa.isSuccess && !isTotpOn(mfa.data)) {
    signals.push({
      id: 'security.two-step-off',
      severity: 'warn',
      domain: t('homeV2.headerZone.domains.security'),
      title: t('homeV2.alerts.twoStepOff'),
      description: t('homeV2.alerts.twoStepOffSub'),
      fix: { label: t('homeV2.alerts.turnOnTwoStep'), onAction: () => navigate('/settings/security') },
    })
  }
  const settled = ready && (!isAdmin || census.kind !== 'loading') && !mfa.isPending
  return { signals, settled }
}
