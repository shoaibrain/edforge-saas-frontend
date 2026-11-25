/**
 * Settings Layout
 *
 * Provides nested routing support for the Settings module.
 * Renders the overview page at /settings and child routes via Outlet.
 * Features a Google Account-inspired overview with Account/Workspace sections.
 */

import { usePermission } from '@edforge/abac'
import { useAppStore } from '../stores/app.store'
import { Outlet, useLocation } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import {
  Shield,
  CreditCard,
  User,
  Palette,
  Paintbrush,
  Building2,
  Settings,
} from 'lucide-react'
import { useAuthStore } from '../stores/auth.store'
import { Avatar } from '@edforge/ui'
import { useCurrentUserAvatar } from '../hooks/useCurrentUserAvatar'
import { useTranslation } from '@edforge/i18n'
import { QuickActionPill, type QuickActionProps } from '../components/settings/SettingsShared'

// ============================================================================
// LAYOUT COMPONENT
// ============================================================================

export default function SettingsPage() {
  const location = useLocation()
  // Check if we're at exactly /settings (not a child route like /settings/account)
  const isExactRoute = location.pathname === '/settings'

  if (isExactRoute) {
    return <SettingsOverviewPage />
  }

  // Render child routes (account, security, etc.)
  return <Outlet />
}

// ============================================================================
// OVERVIEW PAGE
// ============================================================================

function SettingsOverviewPage() {
  const user = useAuthStore((s) => s.user)
  const avatarSrc = useCurrentUserAvatar()
  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <SettingsOverviewContent
        avatarSrc={avatarSrc}
        userName={user?.displayName || user?.name}
        userEmail={user?.email}
        userRole={user?.globalRole}
      />
    </div>
  )
}

function SettingsOverviewContent({
  avatarSrc,
  userName,
  userEmail,
  userRole,
}: {
  avatarSrc?: string
  userName?: string
  userEmail?: string
  userRole?: string
}) {
  const { t } = useTranslation('settings')
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? undefined
  // Only the cards the role can open: each page refuses the same pair.
  const canViewWorkspace = usePermission('view', 'settings:tenant', schoolId)
  const canViewBranding = usePermission('view', 'branding', schoolId)
  const canViewBilling = usePermission('view', 'billing', schoolId)
  const canManageGateways = usePermission('manage', 'billing', schoolId)

  const quickActions: QuickActionProps[] = [
    { label: t('account.title'), icon: User, href: '/settings/account', signature: 'account' },
    { label: t('security.title'), icon: Shield, href: '/settings/security', signature: 'security' },
    { label: t('preferences.title'), icon: Palette, href: '/settings/preferences', signature: 'preferences' },
    { label: t('organization.title'), icon: Building2, href: '/settings/organization', signature: 'organization' },
    ...(canViewWorkspace ? [{ label: t('workspace.title'), icon: Settings, href: '/settings/workspace', signature: 'workspace' as const }] : []),
    // Branding / Fee Structures / Payment Gateways have no bespoke glyph → generic motion.
    ...(canViewBranding ? [{ label: t('overview.actions.branding'), icon: Paintbrush, href: '/settings/branding' }] : []),
    ...(canViewBilling ? [{ label: t('overview.actions.feeStructures'), icon: CreditCard, href: '/finance/configuration/fee-structures' }] : []),
    ...(canManageGateways ? [{ label: t('overview.actions.paymentGateways'), icon: CreditCard, href: '/finance/configuration/payment-gateways' }] : []),
  ]

  return (
    <div className="space-y-10">
      {/* Profile Header - Google Account Style */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col items-center text-center pt-4 pb-6"
      >
        {/* Avatar */}
        <div className="mb-4">
          <Avatar name={userName} src={avatarSrc} size="3xl" className="ring-4 ring-[rgb(var(--background-tertiary))]" />
        </div>

        {/* Name and Email */}
        <motion.h1
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="text-2xl font-bold text-[rgb(var(--text-primary))]"
        >
          {userName || t('overview.fallbackName')}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="text-sm text-[rgb(var(--text-tertiary))] mt-1"
        >
          {userEmail || t('overview.fallbackEmail')}
        </motion.p>

        {/* Role Badge */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="mt-3"
        >
          <span className="px-3 py-1 text-xs font-medium rounded-full bg-[rgb(var(--action-primary-bg))]/10 text-[rgb(var(--action-secondary-fg))]  border border-[rgb(var(--border-focus)/0.35)]">
            {userRole || t('account.fallbackUser')}
          </span>
        </motion.div>
      </motion.div>

      {/* Quick Actions - Pill Buttons */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="flex flex-wrap justify-center gap-2"
      >
        {quickActions.map((action, idx) => (
          <QuickActionPill key={action.label} {...action} delay={idx} />
        ))}
      </motion.div>

      {/* Privacy Note */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6 }}
        className="text-center pt-4"
      >
        <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-md mx-auto">
          {t('privacyNote')}{' '}
          <a href="/privacy" className="text-[rgb(var(--action-secondary-fg))]  hover:underline">
            {t('privacyLearnMore')}
          </a>
        </p>
      </motion.div>
    </div>
  )
}
