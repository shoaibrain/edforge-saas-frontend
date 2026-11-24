/**
 * The security page's session and login-history rows.
 */

import { motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  LogOut,
  MapPin,
  Monitor,
  Smartphone,
  Tablet,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { fadeInUp } from '@/components/settings/SettingsShared'
import { type LoginHistoryEntry, type UserSession } from '@/services/users.service'

// ============================================================================
// DEVICE ICON HELPER
// ============================================================================

export function getDeviceIcon(deviceType: UserSession['deviceType']) {
  switch (deviceType) {
    case 'desktop':
      return Monitor
    case 'mobile':
      return Smartphone
    case 'tablet':
      return Tablet
    default:
      return Globe
  }
}

// ============================================================================
// SESSION CARD (Post-MVP)
// ============================================================================

export interface SessionCardProps {
  session: UserSession
  onRevoke: (sessionId: string) => void
  isRevoking: boolean
}

export function SessionCard({ session, onRevoke, isRevoking }: SessionCardProps) {
  const { t } = useTranslation('settings')
  const Icon = getDeviceIcon(session.deviceType)

  return (
    <motion.div
      variants={fadeInUp}
      className={`p-4 rounded-xl border transition-colors ${
        session.isCurrent
          ? 'bg-[rgb(var(--action-primary-bg))]/5 border-[rgb(var(--border-focus)/0.35)]'
          : 'bg-[rgb(var(--background-secondary))] border-[rgb(var(--border-primary))]'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className={`p-2 rounded-lg ${session.isCurrent ? 'bg-[rgb(var(--action-primary-bg))]/10' : 'bg-[rgb(var(--background-tertiary))]'}`}>
          <Icon className={`w-4 h-4 ${session.isCurrent ? 'text-[rgb(var(--action-secondary-fg))] ' : 'text-[rgb(var(--text-tertiary))]'}`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-medium text-[rgb(var(--text-primary))] truncate">
              {session.browser} on {session.os}
            </p>
            {session.isCurrent && (
              <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-[rgb(var(--action-primary-bg))]/10 text-[rgb(var(--action-secondary-fg))] ">
                Current
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 mt-1 text-xs text-[rgb(var(--text-tertiary))]">
            {session.location && (
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {session.location}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {new Date(session.lastActivityAt).toLocaleString()}
            </span>
          </div>
        </div>

        {!session.isCurrent && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRevoke(session.sessionId)}
            disabled={isRevoking}
            aria-label={t('security.revokeSession')}
            className="text-[rgb(var(--state-danger-fg))] hover:text-[rgb(var(--state-danger-fg))] hover:bg-[rgb(var(--state-danger-bg)/0.18)]0/10"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        )}
      </div>
    </motion.div>
  )
}

// ============================================================================
// LOGIN HISTORY ITEM (Post-MVP)
// ============================================================================

export interface LoginHistoryItemProps {
  entry: LoginHistoryEntry
}

export function LoginHistoryItem({ entry }: LoginHistoryItemProps) {
  const statusConfig: Record<
    LoginHistoryEntry['status'],
    { icon: LucideIcon; color: string; bg: string }
  > = {
    success: { icon: CheckCircle2, color: 'text-[rgb(var(--state-success-fg))]', bg: 'bg-[rgb(var(--state-success-bg)/0.18)]' },
    failed: { icon: XCircle, color: 'text-[rgb(var(--state-danger-fg))]', bg: 'bg-[rgb(var(--state-danger-bg)/0.18)]0/10' },
    blocked: { icon: AlertTriangle, color: 'text-amber-500', bg: 'bg-amber-500/10' },
  }

  const config = statusConfig[entry.status]
  const Icon = config.icon

  return (
    <div className="flex items-center gap-3 py-2 border-b border-[rgb(var(--border-primary))] last:border-0">
      <div className={`p-1.5 rounded-lg ${config.bg}`}>
        <Icon className={`w-3.5 h-3.5 ${config.color}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-[rgb(var(--text-primary))] truncate">{entry.deviceInfo}</p>
        <p className="text-xs text-[rgb(var(--text-tertiary))]">
          {entry.ipAddress} • {new Date(entry.timestamp).toLocaleString()}
        </p>
      </div>
      {entry.failureReason && <span className="text-xs text-[rgb(var(--state-danger-fg))]">{entry.failureReason}</span>}
    </div>
  )
}
