/**
 * The decisions that wait and have no hour, first under "Not on the clock"
 * (shell/today, design 2.0.15): results to publish and refunds. A card is drawn
 * only for an item the inbox lets this person decide.
 */
import { formatSchoolDate } from '@edforge/date-utils'
import type { ApprovalInboxItemDto } from '@aibrains/shared-types'
import type { NeedWords } from './leader-page'

const resultsOf = (items: readonly ApprovalInboxItemDto[]) => items.filter((i) => !!i.results && !!i.approve)
export const refundsOf = (items: readonly ApprovalInboxItemDto[]) => items.filter((i) => i.finance?.type === 'refund' && !!i.approve)

const day = (d: string) => `${new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))}, ${formatSchoolDate(d, 'monthDay')}`

/** "asked for today", "asked for yesterday", "asked for Monday, Feb 1". `on` and `today` are school days. */
function asked(on: string, today: string): string {
  const days = Math.round((Date.parse(today) - Date.parse(on)) / 86_400_000)
  return `asked for ${days === 0 ? 'today' : days === 1 ? 'yesterday' : day(on)}`
}

const list = (words: readonly string[]) => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`)

export function resultsNeed(items: readonly ApprovalInboxItemDto[]): NeedWords | null {
  const ready = resultsOf(items)
  const first = ready[0]?.results
  if (!first) return null
  const one = ready.length === 1
  return {
    key: 'results-to-publish',
    title: one ? `${first.examName} results are ready to publish` : `${ready.length} sets of results are ready to publish`,
    sub: one ? (first.endDate ? `The test ended ${day(first.endDate)}` : undefined) : list([...new Set(ready.flatMap((i) => i.results?.examName ?? []))]),
    // One exam opens on its own page; more are chosen from on the panel.
    action: { label: 'Check and publish', to: one ? 'exam' : 'approvals', params: one ? { examId: ready[0].id } : undefined },
  }
}

/** The one refund's student name (from their record, once read) and the school day it was asked for. */
export interface OneRefund {
  student?: string
  askedOn?: string
  today: string
}

export function refundsNeed(items: readonly ApprovalInboxItemDto[], money: (n: number) => string, one?: OneRefund): NeedWords | null {
  const waiting = refundsOf(items)
  const n = waiting.length
  if (!n) return null
  const amounts = waiting.map((i) => i.finance?.amount)
  const total = amounts.every((a): a is number => a !== undefined) ? money(amounts.reduce((sum, a) => sum + a, 0)) : undefined
  return {
    key: 'refunds-waiting',
    title: n === 1 ? '1 refund is waiting' : `${n} refunds are waiting`,
    sub: (n === 1 ? [one?.student, total, one?.askedOn && asked(one.askedOn, one.today)] : [total]).filter(Boolean).join(' · ') || undefined,
    action: { label: `Review ${n} ${n === 1 ? 'refund' : 'refunds'}`, to: 'approvals' },
  }
}
