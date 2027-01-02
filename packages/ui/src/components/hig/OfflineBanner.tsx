/**
 * The whole page is offline, as the kit draws it (`offlineBanner`, `.banner`):
 * one quiet band at the top of the page that says what is showing. It promises
 * nothing about saving, because most pages don't keep changes: one that does
 * passes its own `message`, or says so in its save bar (FR-2). Renders while the browser is offline,
 * or when `offline` says so.
 */
import type { ReactNode } from 'react'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useOnlineStatus } from '../../hooks/useDeviceSignals'

export interface OfflineBannerProps {
  /** The time the page's figures are from, in the school's format: "10:40 AM". */
  since?: string
  /** Adds "Some things won’t load or save until you’re back online." after the time, for a page whose buttons go off. */
  limits?: boolean
  /** Adds "You can’t make changes until you’re back online." after the time, for a page that takes none offline. */
  locked?: boolean
  /** Override the sentence, e.g. for a page that saves nothing on this device. */
  message?: ReactNode
  /** Show it whatever the browser reports (a page that knows its own connection). */
  offline?: boolean
  className?: string
}

export function OfflineBanner({ since, limits, locked, message, offline, className }: OfflineBannerProps) {
  const online = useOnlineStatus()
  const { t } = useTranslation('common')
  if (offline === false || (offline === undefined && online)) return null
  const text =
    message ??
    (since
      ? t('states.offline.since', {
          since,
          defaultValue: 'No internet. Showing what was here at {{since}}.',
        })
      : t('states.offline.now', { defaultValue: "No internet. Some things won't load or save until you are back online." }))
  return (
    <div role="status" className={cn('ef-banner', className)}>
      <WifiOff aria-hidden="true" />
      <span>
        {text}
        {locked && since && ` ${t('states.offline.locked', { defaultValue: 'You can’t make changes until you’re back online.' })}`}
        {limits && since && ` ${t('states.offline.limits', { defaultValue: 'Some things won’t load or save until you’re back online.' })}`}
      </span>
    </div>
  )
}
