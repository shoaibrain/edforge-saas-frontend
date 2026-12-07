/**
 * Student accounts on the desktop, as the server pages them (S4-07): each
 * row is one account as the list sends it, with no invoice read behind it.
 * The chips are the ones the list API can filter (who owes, everyone); the
 * Grade filter narrows the pages loaded so far (the API has no grade filter
 * yet, edforge#1611), and the page says so. Status (B-5): the list and its
 * summary default to enrolled students; Any status drops that filter.
 */
import type { StudentAccount } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import type { AccountsSearch } from '../../../lib/finance'

/** The chips the account list API can filter: `hasOutstandingBalance`, or none. */
export const DESKTOP_ACCOUNT_CHIPS = ['owes', 'all'] as const
export type AccountChip = (typeof DESKTOP_ACCOUNT_CHIPS)[number]

/**
 * What the account list asks the server for: a search over every account
 * (enrolled or not, so the counter finds anyone), else who owes or everyone,
 * of enrolled students unless Status is any (`enrollment=active`, B-5).
 */
export function accountListParams(search: Pick<AccountsSearch, 'status'>, chip: AccountChip, query: string | null): { search?: string; hasOutstandingBalance?: true; enrollment?: 'active' } {
  if (query) return { search: query }
  const enrollment = search.status === 'all' ? {} : { enrollment: 'active' as const }
  return chip === 'all' ? enrollment : { hasOutstandingBalance: true, ...enrollment }
}

/** The roster statuses a row names; `active` is the default and says nothing. */
export const NAMED_STUDENT_STATUSES = ['inactive', 'pending', 'graduated', 'transferred', 'withdrawn', 'suspended'] as const
export const namedStudentStatus = (a: Pick<StudentAccount, 'studentStatus'>): (typeof NAMED_STUDENT_STATUSES)[number] | null =>
  (NAMED_STUDENT_STATUSES as readonly string[]).includes(a.studentStatus ?? '') ? (a.studentStatus as (typeof NAMED_STUDENT_STATUSES)[number]) : null

/** A link to everyone (All, or the old Nothing owed) widens the list; any other chip is Owes. */
export const accountChipOf = (search: Pick<AccountsSearch, 'chip'>): AccountChip => (search.chip === 'all' || search.chip === 'clear' ? 'all' : 'owes')

export interface AccountRow {
  account: StudentAccount
  name: string
  grade?: string
  /** The balance: open invoices, previous dues and anything else it holds. */
  owed: number
  previous: number
  /** What is past due (`overdueAmount`, edforge#1612); null from a server that does not send it. */
  late: number | null
}

export function accountRow(a: StudentAccount): AccountRow {
  return {
    account: a,
    name: a.studentFullName || a.studentName || '',
    grade: a.gradeLevel,
    owed: roundMoney(a.balance),
    previous: roundMoney(Math.max(0, a.openingBalanceRemaining ?? 0)),
    late: typeof a.overdueAmount === 'number' ? roundMoney(a.overdueAmount) : null,
  }
}

/** The loaded rows in the Grade asked for, most owed first; and every grade among them. */
export function loadedAccountsView(accounts: readonly StudentAccount[], grade: string | undefined, compareGrades: (a: string, b: string) => number): { rows: AccountRow[]; grades: string[] } {
  const all = accounts.map(accountRow)
  const rows = (grade ? all.filter((r) => r.grade === grade) : all).sort((x, y) => y.owed - x.owed || x.name.localeCompare(y.name))
  const grades = [...new Set(all.map((r) => r.grade).filter((g): g is string => !!g))].sort(compareGrades)
  return { rows, grades }
}
