/**
 * Profile › Sign-in: two-step sign-in, the devices signed in now and ending
 * every session (an organization admin). The one sign-in panel replaces this
 * with Give a login (P10).
 */
import { formatSchoolTime } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { AlertTriangle, Globe, Key, MapPin, Monitor, Shield, Smartphone, Tablet } from 'lucide-react'
import type { SecurityOverview, UserSession } from '../../services/people.service'
import { formatDate } from '../../lib/utils'

function DeviceIcon({ deviceType }: { deviceType: string }) {
    switch (deviceType) {
        case 'mobile':
            return <Smartphone className="w-4 h-4" />
        case 'tablet':
            return <Tablet className="w-4 h-4" />
        default:
            return <Monitor className="w-4 h-4" />
    }
}

export function SecuritySection({
    security,
    sessions,
    isLoading,
    canTerminate,
    onTerminateAll,
}: {
    security?: SecurityOverview
    sessions?: UserSession[]
    isLoading: boolean
    canTerminate?: boolean
    onTerminateAll?: () => void
}) {
    const { t, i18n } = useTranslation('people')
    return (
        <div className="space-y-6"
        >
            {isLoading ? (
                <div className="space-y-6">
                    <div className="animate-pulse h-48 bg-[rgb(var(--background-secondary))] rounded-xl" />
                    <div className="animate-pulse h-64 bg-[rgb(var(--background-secondary))] rounded-xl" />
                </div>
            ) : (
                <>
                    <div>
                        {/* Security Status */}
                        <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-primary))] p-6">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] mb-4">Security Status</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className={`p-2 rounded-lg ${security?.mfaEnabled ? 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'}`}>
                                        <Shield className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Two-Factor Auth
                                        </p>
                                        <p className={`text-xs ${security?.mfaEnabled ? 'text-[rgb(var(--state-success-fg))] ' : 'text-[rgb(var(--state-warning-fg))]'}`}>
                                            {security?.mfaEnabled == null ? '—' : security.mfaEnabled ? `Enabled (${security.mfaMethod || 'TOTP'})` : 'Not Enabled'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className="p-2 rounded-lg bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]">
                                        <Monitor className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Active Sessions
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.activeSessions ?? 0} device{(security?.activeSessions ?? 0) !== 1 ? 's' : ''}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className="p-2 rounded-lg bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]">
                                        <Key className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Password
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.passwordLastChangedAt
                                                ? `Changed ${formatDate(security.passwordLastChangedAt)}`
                                                : 'Never changed'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3 p-3 rounded-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-secondary))]">
                                    <div className={`p-2 rounded-lg ${(security?.failedLoginAttempts ?? 0) > 0 ? 'bg-[rgb(var(--state-danger-bg)/0.18)] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--state-success-bg)/0.18)] text-[rgb(var(--state-success-fg))]'}`}>
                                        <AlertTriangle className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                            Failed Logins
                                        </p>
                                        <p className="text-xs text-[rgb(var(--text-secondary))]">
                                            {security?.failedLoginAttempts ?? 0} recent attempts
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Recommendations */}
                    {security?.recommendations && security.recommendations.length > 0 && (
                        <div className="bg-[rgb(var(--state-warning-bg)/0.5)] border border-[rgb(var(--state-warning-border)/0.3)] rounded-xl p-6">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] mb-3 flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-[rgb(var(--state-warning-fg))]" />
                                Security Recommendations
                            </h3>
                            <ul className="space-y-2">
                                {security.recommendations.map((rec, index) => (
                                    <li key={index} className="text-sm text-[rgb(var(--text-secondary))] flex items-start gap-2">
                                        <span className="text-[rgb(var(--state-warning-fg))] mt-0.5">•</span>
                                        {rec}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Active Sessions */}
                    <div className="bg-[rgb(var(--background-secondary))] rounded-xl border border-[rgb(var(--border-primary))] p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))] flex items-center gap-2">
                                <Monitor className="w-4 h-4 text-[rgb(var(--text-tertiary))]" />
                                Active Sessions
                            </h3>
                            {canTerminate && sessions && sessions.length > 0 && (
                                <Button variant="danger" size="sm" onClick={onTerminateAll}>
                                    {t('detail.security.terminateAll')}
                                </Button>
                            )}
                        </div>
                        {sessions && sessions.length > 0 ? (
                            <div className="space-y-3">
                                {sessions.map((session) => (
                                    <div
                                        key={session.sessionId}
                                        className={`flex items-center justify-between p-4 rounded-lg border ${session.isCurrent
                                            ? 'border-[rgb(var(--border-focus)/0.35)] bg-[rgb(var(--state-info-bg)/0.12)]'
                                            : 'border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-lg bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
                                                <DeviceIcon deviceType={session.deviceType} />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                                        {session.browser} on {session.os}
                                                    </p>
                                                    {session.isCurrent && (
                                                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--tint-ink))] ">
                                                            Current
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-3 text-xs text-[rgb(var(--text-tertiary))] mt-1">
                                                    <span className="flex items-center gap-1">
                                                        <Globe className="w-3 h-3" />
                                                        {session.ipAddress}
                                                    </span>
                                                    {session.location && (
                                                        <span className="flex items-center gap-1">
                                                            <MapPin className="w-3 h-3" />
                                                            {session.location}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs text-[rgb(var(--text-tertiary))]">Last active</p>
                                            <p className="text-sm text-[rgb(var(--text-secondary))]">
                                                {formatDate(session.lastActivityAt)} · {formatSchoolTime(session.lastActivityAt, { language: i18n.language })}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-[rgb(var(--text-tertiary))] text-center py-8">
                                No active sessions found
                            </p>
                        )}
                    </div>
                </>
            )}
        </div>
    )
}

