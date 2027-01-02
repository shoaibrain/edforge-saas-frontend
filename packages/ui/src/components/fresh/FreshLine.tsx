/**
 * FreshLine (FR-1, TD-5): one quiet line per block that says how old its
 * figures are. "Just now" within the first minute, then "As of 10:48 AM" on
 * the school's clock (tenant time zone, 12-hour, UI language). Offline the time
 * stays and says so ("As of 10:48 AM · offline"), and saves waiting for the
 * connection are counted in words ("· 3 waiting to send"). A page that draws
 * the frame's offline banner (`banner`) opens it with "No internet" instead.
 *
 * The time is never earlier than the newest row the block shows: pass those
 * rows' times as `newest`.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatSchoolTime, localDigits } from '@edforge/date-utils'
import { useWaitingSaveCounts } from '@edforge/config/waiting-saves'
import { cn } from '../../utils'
import { useOnlineStatus } from '../../hooks/useDeviceSignals'
import { JUST_NOW_MS, freshTime, type FreshTime } from './fresh-text'

export interface FreshLineProps {
  /** When the block's figures were read: the query's `dataUpdatedAt`, or the server's `asOf`. */
  asOf: FreshTime
  /** The times of the rows the block shows (a payment's time, a mark's time): the line is never earlier than the newest. */
  newest?: FreshTime | readonly FreshTime[]
  /** The school's time zone; the workspace's by default. */
  timeZone?: string
  /** Shown offline whatever the browser says (fixtures, a read that failed). */
  offline?: boolean
  /** Saves waiting to send; the shared waiting-saves count by default. */
  waiting?: number
  /** Said last: what the page keeps while the signal is gone. */
  note?: string
  /** Offline, say it first: "No internet · as of 10:48 AM". */
  banner?: boolean
  /** A small mark before the words (the no-signal glyph). */
  glyph?: ReactNode
  className?: string
}

export function FreshLine({ asOf, newest, timeZone, offline, waiting, note, banner, glyph, className }: FreshLineProps) {
  const { t, i18n } = useTranslation('common')
  const online = useOnlineStatus()
  const counts = useWaitingSaveCounts()
  const isOffline = offline ?? !online
  const count = waiting ?? counts.waiting
  const at = freshTime(asOf, newest)
  const [now, setNow] = useState(() => Date.now())

  const justNow = at !== null && !isOffline && now - at < JUST_NOW_MS
  useEffect(() => {
    setNow(Date.now())
    if (at === null) return
    const left = at + JUST_NOW_MS - Date.now()
    if (left <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), left + 50)
    return () => clearTimeout(timer)
  }, [at])

  const text = useMemo(() => {
    if (at === null) return null
    const time = () => formatSchoolTime(new Date(at), { timeZone, language: i18n.language })
    const lost = banner && isOffline
    const parts = lost
      ? [t('fresh.noInternet', { time: time(), defaultValue: 'No internet · as of {{time}}' })]
      : [justNow ? t('fresh.justNow', { defaultValue: 'Just now' }) : t('fresh.asOf', { time: time(), defaultValue: 'As of {{time}}' })]
    if (isOffline && !lost) parts.push(t('fresh.offline', { defaultValue: 'offline' }))
    if (count > 0) parts.push(t('fresh.waiting', { count, n: localDigits(count, i18n.language), defaultValue: '{{n}} waiting to send' }))
    if (note) parts.push(note)
    return parts.join(' · ')
  }, [at, justNow, isOffline, banner, count, note, t, timeZone, i18n.language])

  if (text === null || at === null) return null
  return (
    <p className={cn('ef-fresh text-phone-footnote leading-4.5 tabular-nums text-[rgb(var(--text-secondary))]', className)}>
      {glyph}
      <time dateTime={new Date(at).toISOString()}>{text}</time>
    </p>
  )
}
