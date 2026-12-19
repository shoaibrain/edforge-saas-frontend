/**
 * Student accounts on the shared table (F-4c): what each preset asks the
 * account list API for, and one row per account as the list sends it, with
 * no invoice read behind it (S4-07).
 *
 * The accountant opens on 30+ days late and the school's leaders on 60+, both
 * ranked most days late first. "Promised this week" has no server filter: it
 * reads who owes, most pressing first, and keeps the promises that fall this
 * week among the pages loaded, and the page says so.
 */
import type { CollectionChannel, PayerContact, StudentAccount } from '@edforge/types'
import type { StudentAccountListParams } from '@edforge/finance-services'
import { roundMoney } from '../../../utils/amount'
import { dayLabel, type CalendarKind } from '../../../lib/finance'

export type AccountsPersona = 'accountant' | 'leader'
const ACCOUNT_PRESETS = ['promised', 'plan', 'owes', 'everyone'] as const
export type AccountPreset = 'late30' | 'late60' | (typeof ACCOUNT_PRESETS)[number]

/** The preset an absent `show` stands for: where each persona opens. */
const openingPreset = (persona: AccountsPersona): AccountPreset => (persona === 'accountant' ? 'late30' : 'late60')

export function presetOf(show: string | undefined, persona: AccountsPersona, contract: boolean): AccountPreset {
  if (show === 'plan' && !contract) return openingPreset(persona)
  if (show === 'promised' && persona !== 'accountant') return openingPreset(persona)
  return (ACCOUNT_PRESETS as readonly string[]).includes(show ?? '') ? (show as AccountPreset) : openingPreset(persona)
}

export type AccountsParams = Omit<StudentAccountListParams, 'limit' | 'cursor'>

/**
 * The list read for a preset. A search goes over every account. With the
 * edforge#1768 contract (finS6Contracts) the late, plan and class filters
 * and the sorts go to the server; without it the late presets keep the
 * ranked read (`sort=daysLate` with `minDaysLate`) and nothing new is sent.
 */
export function accountsParams(preset: AccountPreset, { query, grade, contract }: { query: string | null; grade?: string; contract: boolean }): AccountsParams {
  if (query) return { search: query, include: 'payerContact' }
  const base = { enrollment: 'active' as const, include: 'payerContact' as const, ...(contract && grade ? { gradeLevel: grade } : {}) }
  switch (preset) {
    case 'late30':
      return contract ? { ...base, late: true, minDaysLate: 31, sort: 'daysLate' } : { ...base, sort: 'daysLate', minDaysLate: 31 }
    case 'late60':
      return contract ? { ...base, over60: true, sort: 'daysLate' } : { ...base, sort: 'daysLate', minDaysLate: 61 }
    case 'promised':
      return contract ? { ...base, hasOutstandingBalance: true, sort: 'followUp' } : { ...base, hasOutstandingBalance: true }
    case 'plan':
      return { ...base, onAgreement: true, sort: 'owed' }
    case 'owes':
      return contract ? { ...base, hasOutstandingBalance: true, sort: 'owed' } : { ...base, hasOutstandingBalance: true }
    case 'everyone':
      return contract ? { ...base, sort: 'name' } : base
  }
}

/** How the list is ordered, for the words under it. */
export const presetOrder = (preset: AccountPreset, contract: boolean): 'daysLate' | 'owed' | 'name' | 'followUp' | null =>
  preset === 'late30' || preset === 'late60'
    ? 'daysLate'
    : !contract
      ? null
      : preset === 'promised'
        ? 'followUp'
        : preset === 'everyone'
          ? 'name'
          : 'owed'

export interface AccountRow {
  account: StudentAccount
  name: string
  grade?: string
  /** The balance: open invoices, previous dues and anything else it holds. */
  owed: number
  /** Days since the oldest open invoice fell due; null when the server does not send it. */
  daysLate: number | null
  /** Who to call (`include=payerContact`): null = no one can be contacted, undefined = not read. */
  contact: PayerContact | null | undefined
}

export function accountRow(a: StudentAccount): AccountRow {
  const days = a.oldestDaysLate ?? a.daysLate
  return {
    account: a,
    name: a.studentFullName || a.studentName || '',
    grade: a.gradeLevel,
    owed: roundMoney(a.balance),
    daysLate: typeof days === 'number' ? days : null,
    contact: a.payerContact,
  }
}

/** The days from `from` to `to`, both school days (YYYY-MM-DD). */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

/** A pending promise that falls today or in the six days after. */
export function promisedThisWeek(a: Pick<StudentAccount, 'promise'>, today: string): boolean {
  if (a.promise?.state !== 'pending') return false
  const d = daysBetween(today, a.promise.promisedDate)
  return d >= 0 && d <= 6
}

/** A day without its year ("20 Poush", "November 20"), for a row's quiet words. */
export function shortDay(isoDate: string, calendar: CalendarKind, lang: 'en' | 'ne'): string {
  return dayLabel(isoDate, calendar, lang).replace(/,?\s+\S+$/, '')
}

const CONTACT_WORD: Record<CollectionChannel, 'messaged' | 'called' | 'visited' | 'contacted'> = {
  whatsapp: 'messaged',
  in_app: 'messaged',
  push: 'messaged',
  phone: 'called',
  visit: 'visited',
  other: 'contacted',
}

/** The last contact: a pending promise shows its date; else the last notice; else none yet. */
export function lastContact(a: Pick<StudentAccount, 'promise' | 'lastNotice'>, day: (iso: string) => string, t: (key: string, o?: Record<string, unknown>) => string): string {
  if (a.promise?.state === 'pending') return t('accountsTable.contact.promised', { date: day(a.promise.promisedDate) })
  if (a.lastNotice) return t(`accountsTable.contact.${CONTACT_WORD[a.lastNotice.channel] ?? 'contacted'}`, { date: day(a.lastNotice.sentAt) })
  return t('accountsTable.contact.none')
}

/** The plan in a few words: the next part of a running instalment plan, an agreement, or none. */
export function planWords(a: Pick<StudentAccount, 'instalmentPlan' | 'followUp'>, day: (iso: string) => string, t: (key: string, o?: Record<string, unknown>) => string): { text: string; on: boolean } {
  const plan = a.instalmentPlan
  if (plan?.state === 'active') {
    const next = plan.instalments.find((p) => p.state !== 'kept') ?? plan.instalments[plan.instalments.length - 1]
    if (next) return { text: t('accountsTable.plan.part', { n: next.seq, of: plan.instalments.length, date: day(next.dueDate) }), on: true }
  }
  if (a.followUp?.reasons.some((r) => r.code === 'ON_AGREEMENT')) return { text: t('accountsTable.plan.on'), on: true }
  return { text: t('accountsTable.plan.none'), on: false }
}
