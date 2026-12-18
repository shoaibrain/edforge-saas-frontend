/**
 * WaitingNote (FR-2): a save that waits stays where it was made. Under its row
 * or in its save bar one quiet line says "Saved on this phone · sends when
 * online"; when the server confirms it the line reads "Sent 10:52 AM" and fades.
 * A save the server refused (parked) says so in words with Send again and
 * Discard: never a banner, a modal or a blocked screen.
 *
 * Feed it the row's save: `useWaitingSave(id)` from `@edforge/config/waiting-saves`.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CircleAlert, Check, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { formatSchoolTime } from '@edforge/date-utils'
import type { WaitingSave } from '@edforge/config/waiting-saves'
import { cn, focusRing } from '../../utils'
import { useOnlineStatus } from '../../hooks/useDeviceSignals'
import { parkedReasonText, type T } from './fresh-text'

export interface WaitingNoteProps {
  /** The row's save; nothing shows without one (it was sent and has faded). */
  save: Pick<WaitingSave, 'status' | 'sentAt' | 'reason'> | null | undefined
  /** Send a parked save again: a new save. Without it the parked line has no Send again. */
  onRetry?: () => void
  /** Drop a parked save from this device. Without it the parked line has no Discard. */
  onDiscard?: () => void
  /** The school's time zone, for "Sent 10:52 AM"; the workspace's by default. */
  timeZone?: string
  /** Shown offline whatever the browser says (fixtures). */
  offline?: boolean
  className?: string
}

const plain = cn(
  'inline-flex min-h-8 items-center rounded-[var(--radius-md)] px-3 text-phone-footnote font-medium text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft))] phone:min-h-11',
  focusRing,
)

export function WaitingNote({ save, onRetry, onDiscard, timeZone, offline, className }: WaitingNoteProps) {
  const { t, i18n } = useTranslation('common')
  const online = useOnlineStatus()
  const reduce = useReducedMotion()
  const isOffline = offline ?? !online

  let body: ReactNode = null
  if (save?.status === 'parked') {
    body = (
      <>
        <span className="inline-flex min-w-0 items-center gap-2 text-[rgb(var(--state-warning-fg))]">
          <CircleAlert aria-hidden="true" className="h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
          {t('fresh.parked', { why: parkedReasonText(save.reason, t as T, i18n.language), defaultValue: 'Not sent: {{why}}' })}
        </span>
        {(onRetry || onDiscard) && (
          <span className="inline-flex items-center gap-1">
            {onRetry && (
              <button type="button" className={plain} onClick={onRetry}>
                {t('fresh.sendAgain', { defaultValue: 'Send again' })}
              </button>
            )}
            {onDiscard && (
              <button type="button" className={plain} onClick={onDiscard}>
                {t('fresh.discard', { defaultValue: 'Discard' })}
              </button>
            )}
          </span>
        )}
      </>
    )
  } else if (save?.status === 'sent') {
    body = (
      <span className="inline-flex items-center gap-2">
        <Check aria-hidden="true" className="h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
        {t('fresh.sent', { time: formatSchoolTime(save.sentAt ? new Date(save.sentAt) : new Date(), { timeZone, language: i18n.language }), defaultValue: 'Sent {{time}}' })}
      </span>
    )
  } else if (save) {
    body = (
      <span className="inline-flex items-center gap-2">
        <Clock aria-hidden="true" className="h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
        {isOffline
          ? t('fresh.keptOffline', { defaultValue: 'Saved on this phone · sends when online' })
          : t('fresh.keptSending', { defaultValue: 'Saved on this phone · sending' })}
      </span>
    )
  }

  const line = 'flex flex-wrap items-center gap-x-3.5 gap-y-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'
  if (reduce) {
    return (
      <div role="status" className={className}>
        {body && <div className={line}>{body}</div>}
      </div>
    )
  }
  return (
    <div role="status" className={className}>
      <AnimatePresence initial={false}>
        {body && (
          <motion.div
            key={save?.status === 'parked' ? 'parked' : 'line'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}
            className={line}
          >
            {body}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
