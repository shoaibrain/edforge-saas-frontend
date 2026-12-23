/**
 * How fresh a page is, in one quiet line (FR-1, the kit's `.ef-fresh`). Offline,
 * it says so in the same line with the time its figures are from and that
 * changes save on this phone (`.offline-line`): no banner over a page that only
 * needs to say how fresh it is.
 */
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'

export interface OfflineLineProps {
  /** The time the figures are from, in the school's format: "9:40 AM". */
  asOf: string
  /** Offline: adds "offline · changes save on this phone". */
  offline?: boolean
  className?: string
}

export function OfflineLine({ asOf, offline = false, className }: OfflineLineProps) {
  const { t } = useTranslation('common')
  if (!offline) return <p className={cn('ef-fresh', className)}>{t('states.fresh.asOf', { asOf, defaultValue: 'As of {{asOf}}' })}</p>
  return (
    <p role="status" className={cn('ef-fresh offline-line', className)}>
      <WifiOff aria-hidden="true" />
      {t('states.fresh.offline', { asOf, defaultValue: 'As of {{asOf}} · offline · changes save on this phone' })}
    </p>
  )
}
