/**
 * The top of Sign-in & security: a large shield, what it means in words, and
 * the one next thing to do. Two-step is the only step it counts, because it
 * is the only one a person can still take here (the password rule is
 * enforced at every change).
 *
 * When Cognito can't be read the header says so; it never claims protected
 * or unprotected without knowing.
 */
import { useId } from 'react'
import { ShieldAlert, ShieldCheck, ShieldQuestion, Shield } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Skeleton } from '@edforge/ui'
import type { ProtectionStatus } from '@/lib/settings/security'
import { IconTile, type IconTileTone } from './IconTile'

const LOOK: Record<ProtectionStatus, { icon: typeof Shield; tone: IconTileTone }> = {
  checking: { icon: Shield, tone: 'neutral' },
  unknown: { icon: ShieldQuestion, tone: 'neutral' },
  protected: { icon: ShieldCheck, tone: 'success' },
  needsTwoStep: { icon: ShieldAlert, tone: 'warning' },
}

export interface SecurityStatusHeaderProps {
  status: ProtectionStatus
  isAdmin: boolean
  onTurnOn: () => void
  canTurnOn: boolean
  onRetry: () => void
  retrying: boolean
}

export function SecurityStatusHeader({ status, isAdmin, onTurnOn, canTurnOn, onRetry, retrying }: SecurityStatusHeaderProps) {
  const { t } = useTranslation('settings')
  const { icon, tone } = LOOK[status]
  const titleId = useId()

  const title =
    status === 'protected'
      ? t('security.v2.status.protectedTitle')
      : status === 'needsTwoStep'
        ? t('security.v2.status.stepsTitle', { count: 1 })
        : status === 'unknown'
          ? t('security.v2.status.unknownTitle')
          : t('security.v2.status.checkingTitle')

  const body =
    status === 'protected'
      ? t('security.page.onStrip')
      : status === 'needsTwoStep'
        ? isAdmin
          ? t('security.page.offStripAdmin')
          : t('security.page.offStrip')
        : status === 'unknown'
          ? t('security.v2.status.unknownBody')
          : null

  return (
    <section
      aria-labelledby={titleId}
      aria-busy={status === 'checking' || undefined}
      data-status={status}
      className="flex flex-col items-center gap-3.5 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-5.5 py-7 text-center sm:flex-row sm:items-center sm:text-left"
    >
      <IconTile icon={icon} tone={tone} size="lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id={titleId} className="m-0 text-xl font-semibold leading-7 text-[rgb(var(--text-primary))]">
          {title}
        </h2>
        {body ? (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{body}</p>
        ) : (
          <Skeleton className="mx-auto h-3.5 w-3/5 sm:mx-0" />
        )}
      </div>
      {status === 'needsTwoStep' && (
        <Button onClick={onTurnOn} disabled={!canTurnOn} className="flex-none">
          {t('security.v2.status.turnOn')}
        </Button>
      )}
      {status === 'unknown' && (
        <Button variant="outline" onClick={onRetry} disabled={retrying} className="flex-none">
          {t('security.v2.status.checkAgain')}
        </Button>
      )}
    </section>
  )
}
