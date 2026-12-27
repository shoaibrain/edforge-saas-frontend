/**
 * Accounts (design 2.0 accounts, by family): which families to call today,
 * most days late first. The accountant opens on 30+ days late with the parent
 * and their phone; the principal, the admin and the vice principal open on
 * 60+ days late with the plan instead. Figures come from the server; this
 * only sorts, filters and chooses who a reminder goes to.
 */
import { decides, moneyRight, offeredNow, seesBilledTwice, type FinancePersona } from './rights'

type AccountPlan = 'none' | 'up-to-date' | 'behind' | 'waits-for-principal'

export interface AccountRow {
  id: string
  owed: number
  daysLate: number
  plan: AccountPlan
  /** The date a parent promised to pay, if any (YYYY-MM-DD). */
  promisedOn: string | null
  /** The last time a reminder went to this family (YYYY-MM-DD). */
  remindedOn: string | null
}

export type AccountsPreset = 'all' | 'late-30' | 'late-60' | 'promised-this-week' | 'on-plan' | 'plan-waits' | 'credit'

export interface AccountsLens {
  presets: AccountsPreset[]
  opensOn: AccountsPreset
  /** The fourth and fifth columns: the parent with their phone, or the plan. */
  columns: 'parent-phone' | 'plan'
  /** Billed twice sits after the divider as the alert preset (R-5: never for the vice principal). */
  billedTwice: boolean
  /** Print statements beside Remind in the ticked-rows toolbar. */
  printStatements: boolean
}

/**
 * The accountant's lens wins when a person holds both, because the counter
 * work is theirs; the principal's approval preset is added for the principal.
 */
export function accountsLens(personas: readonly FinancePersona[], approvalsLive?: boolean): AccountsLens {
  const accountant = personas.includes('accountant')
  const planWaits = decides(moneyRight(personas, 'payment-plan')) && offeredNow('approve', approvalsLive)
  if (accountant) {
    return {
      presets: ['all', 'late-30', 'promised-this-week', 'on-plan', ...(planWaits ? (['plan-waits'] as const) : []), 'credit'],
      opensOn: 'late-30',
      columns: 'parent-phone',
      billedTwice: seesBilledTwice(personas),
      printStatements: true,
    }
  }
  return {
    presets: ['all', 'late-60', ...(planWaits ? (['plan-waits'] as const) : []), 'credit'],
    opensOn: 'late-60',
    columns: 'plan',
    billedTwice: seesBilledTwice(personas),
    printStatements: false,
  }
}

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Monday to Sunday of the week holding `today`. */
function weekOf(today: string): [string, string] {
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const start = addDays(today, -dow)
  return [start, addDays(start, 6)]
}

/** The rows a preset shows, most days late first, then most owed. `credit` is its own list and returns none here. */
export function rowsFor(preset: AccountsPreset, rows: readonly AccountRow[], today: string): AccountRow[] {
  const [mon, sun] = weekOf(today)
  const keep: Record<AccountsPreset, (r: AccountRow) => boolean> = {
    all: () => true,
    'late-30': (r) => r.daysLate >= 30,
    'late-60': (r) => r.daysLate >= 60,
    'promised-this-week': (r) => r.promisedOn != null && r.promisedOn >= mon && r.promisedOn <= sun,
    'on-plan': (r) => r.plan === 'up-to-date' || r.plan === 'behind',
    'plan-waits': (r) => r.plan === 'waits-for-principal',
    credit: () => false,
  }
  return rows.filter(keep[preset]).sort((a, b) => b.daysLate - a.daysLate || b.owed - a.owed || a.id.localeCompare(b.id))
}

export type HeldBack = 'reminded-this-week' | 'plan-up-to-date' | 'promise-not-due'

/** Why a family is left out of the ticked set by default; null when it goes in. Adding one back is a choice. */
export function heldBackFromReminder(row: AccountRow, today: string): HeldBack | null {
  if (row.remindedOn != null && row.remindedOn > addDays(today, -7)) return 'reminded-this-week'
  if (row.plan === 'up-to-date') return 'plan-up-to-date'
  if (row.promisedOn != null && row.promisedOn >= today) return 'promise-not-due'
  return null
}

/** The families ticked when someone ticks every row of the shown list. */
export function defaultRemindSet(shown: readonly AccountRow[], today: string): string[] {
  return shown.filter((r) => r.owed > 0 && heldBackFromReminder(r, today) == null).map((r) => r.id)
}

export interface RemindCheck {
  send: string[]
  /** Paid since the list loaded, or gone from the list: left out, and the result says how many. */
  paidSince: number
}

/** Read again when Remind is pressed: a family that has paid since the list loaded is left out. */
export function recheckRemind(ticked: readonly string[], fresh: readonly AccountRow[]): RemindCheck {
  const byId = new Map(fresh.map((r) => [r.id, r]))
  const send = ticked.filter((id) => (byId.get(id)?.owed ?? 0) > 0)
  return { send, paidSince: ticked.length - send.length }
}
