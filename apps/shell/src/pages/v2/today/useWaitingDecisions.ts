/**
 * The "Not on the clock" cards for results to publish and refunds, from the
 * approvals inbox the frame already counts. A card is drawn for what the inbox
 * lets this person approve; a vice principal is asked about results only. A read
 * that hasn't answered draws no card.
 */
import { useMemo } from 'react'
import { useApprovalsInbox, useStudentRecord } from '@edforge/api-client/hooks'
import { refundsNeed, refundsOf, resultsNeed } from './model/waiting'
import type { NeedWords } from './model/leader-page'

export interface WaitingDecisions {
  results: NeedWords | null
  refunds: NeedWords | null
  /** The inbox answered for everything this person decides, so no card means nothing waits. */
  answered: boolean
  /** The inbox was refused or didn't answer. */
  failed: boolean
  /** A source the inbox itself couldn't read, of those this person decides: never counted as none. */
  unread: { results: boolean; refunds: boolean }
  retry: () => void
}

const schoolDay = (at: string, timeZone: string | undefined) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone }).format(new Date(at))

export function useWaitingDecisions(schoolId: string, { canRead, refunds, money, today, timeZone }: { canRead: boolean; refunds: boolean; money: (n: number) => string; today: string; timeZone?: string }): WaitingDecisions {
  const inbox = useApprovalsInbox(schoolId, { canRead })
  const items = canRead ? inbox.data?.items : undefined
  const waiting = refunds && items ? refundsOf(items) : []
  const studentId = waiting.length === 1 ? waiting[0].finance?.studentIds?.[0] : undefined
  const unavailable = inbox.data?.unavailable ?? []
  const failed = canRead && (inbox.state === 'failed' || (inbox.state === 'refused' && !!inbox.error))
  const resultsUnread = canRead && unavailable.includes('results_publish')
  const refundsUnread = canRead && refunds && unavailable.includes('finance')
  const answered = !!items && !inbox.stale && !resultsUnread && !refundsUnread
  const { refetch } = inbox
  const record = useStudentRecord(schoolId, studentId, { canRead: !!studentId })
  const student = studentId && record.data ? `${record.data.firstName} ${record.data.lastName}` : undefined
  const requestedAt = waiting.length === 1 ? waiting[0].finance?.requestedAt : undefined
  const askedOn = requestedAt ? schoolDay(requestedAt, timeZone) : undefined
  return useMemo(
    () => ({ results: items ? resultsNeed(items) : null, refunds: items && refunds ? refundsNeed(items, money, { student, askedOn, today }) : null, answered, failed, unread: { results: resultsUnread, refunds: refundsUnread }, retry: () => void refetch() }),
    [items, refunds, money, student, askedOn, today, answered, failed, resultsUnread, refundsUnread, refetch],
  )
}
