/**
 * How fresh a page is, in one quiet line (FR-1, the kit's `.ef-fresh`). Offline,
 * it says so in the same line with the time its figures are from and, where the
 * page keeps changes made offline, that they save on this phone (`.offline-line`): no banner over a page that only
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
  /** False on a page that can't save offline: the line stops at "offline". */
  savesHere?: boolean
  /** On a page that can't save offline: what it can't do until the person is back. The line then opens with "No internet". */
  note?: string
  className?: string
}

export function OfflineLine({ asOf, offline = false, savesHere = true, note, className }: OfflineLineProps) {
  const { t } = useTranslation('common')
  const fresh = t('states.fresh.asOf', { asOf, defaultValue: 'As of {{asOf}}' })
  const cannot = note && t('states.fresh.noInternet', { asOf, note, defaultValue: 'No internet · as of {{asOf}} · {{note}}' })
  if (!offline) return <p className={cn('ef-fresh', className)}>{fresh}</p>
  return (
    <p role="status" className={cn('ef-fresh offline-line', className)}>
      <WifiOff aria-hidden="true" />
      {savesHere
        ? t('states.fresh.offline', { asOf, defaultValue: 'As of {{asOf}} · offline · changes save on this phone' })
        : cannot || `${fresh} · ${t('fresh.offline', { defaultValue: 'offline' })}`}
    </p>
  )
}
