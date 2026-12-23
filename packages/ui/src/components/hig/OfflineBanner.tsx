/**
 * The whole page is offline, as the kit draws it (`offlineBanner`, `.banner`):
 * one quiet band at the top of the page that says what is showing and that
 * changes wait on this device. It is only for the whole page; a save that waits
 * says so in its own save bar (FR-2). Renders while the browser is offline,
 * or when `offline` says so.
 */
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { useOnlineStatus } from '../../hooks/useDeviceSignals'

export interface OfflineBannerProps {
  /** The time the page's figures are from, in the school's format: "10:40 AM". */
  since?: string
  /** Override the sentence, e.g. for a page that saves nothing on this device. */
  message?: string
  /** Show it whatever the browser reports (a page that knows its own connection). */
  offline?: boolean
  className?: string
}

export function OfflineBanner({ since, message, offline, className }: OfflineBannerProps) {
  const online = useOnlineStatus()
  const { t } = useTranslation('common')
  if (offline === false || (offline === undefined && online)) return null
  const text =
    message ??
    (since
      ? t('states.offline.since', {
          since,
          defaultValue: 'No internet. Showing what was here at {{since}}. Changes wait on this device and send by themselves.',
        })
      : t('states.offline.now', { defaultValue: 'No internet. Changes wait on this device and send by themselves.' }))
  return (
    <div role="status" className={cn('ef-banner', className)}>
      <WifiOff aria-hidden="true" />
      <span>{text}</span>
    </div>
  )
}
