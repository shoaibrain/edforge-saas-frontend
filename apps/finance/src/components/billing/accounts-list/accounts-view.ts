/**
 * Student accounts on the desktop, as the server pages them (S4-07): each
 * row is one account as the list sends it, with no invoice read behind it.
 * The chips are the ones the list API can filter (who owes, who is late,
 * ranked with who to call (R4B-5), everyone); the
 * Grade filter narrows the pages loaded so far (the API has no grade filter
 * yet, edforge#1611), and the page says so. Status (B-5): the list and its
 * summary default to enrolled students; Any status drops that filter.
 */
import type { PayerContact, StudentAccount } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import type { StudentAccountListParams } from '@edforge/finance-services'
import type { AccountsSearch } from '../../../lib/finance'

export type AccountChip = 'owes' | 'late' | 'all'

/**
 * What the account list asks the server for: a search over every account
 * (enrolled or not, so the counter finds anyone), else who owes or everyone,
 * of enrolled students unless Status is any (`enrollment=active`, B-5).
 */
export function accountListParams(
  search: Pick<AccountsSearch, 'status' | 'sort'> & Partial<Pick<AccountsSearch, 'grade' | 'show'>>,
  chip: AccountChip,
  query: string | null,
  /** edforge#1768 (finS6Contracts): the grade and the Show filter go to the server instead of narrowing loaded pages. */
  server = false,
): Pick<StudentAccountListParams, 'search' | 'late' | 'hasOutstandingBalance' | 'enrollment' | 'sort' | 'include' | 'gradeLevel' | 'over60' | 'previousDues' | 'onAgreement' | 'neverPaid'> {
  if (query) return { search: query }
  const enrollment = search.status === 'all' ? {} : { enrollment: 'active' as const }
  const narrowed = server ? { ...(search.grade ? { gradeLevel: search.grade } : {}), ...(search.show && search.show !== 'owes' ? { [search.show]: true as const } : {}) } : {}
  // Late (R4B-5): the server ranks the accounts with something past due, with who to call.
  // `late` with a days-late order is read page by page; the amount order alone is one page with no cursor.
  if (chip === 'late') {
    // With the contract, both orders are read from the list that carries follow-up, promises and last contact, page by page.
    if (server) return { sort: search.sort === 'owed' ? 'owed' : 'followUp', late: true, include: 'payerContact', ...enrollment, ...narrowed }
    const order = search.sort === 'owed' ? { sort: 'overdueAmount' as const } : { sort: 'daysLate' as const, late: true as const }
    return { ...order, include: 'payerContact', ...enrollment, ...narrowed }
  }
  // The server orders the whole school; ordering the loaded pages here would hide a larger balance further on.
  return { sort: 'owed', ...(chip === 'all' ? {} : { hasOutstandingBalance: true as const }), ...enrollment, ...narrowed }
}

/** The one order the server cannot page (most overdue without the contract): it stops at the first 50 and says there are no more. */
export const cutAtFirstPage = (params: Pick<StudentAccountListParams, 'sort'>, loaded: number, hasMore: boolean) =>
  params.sort === 'overdueAmount' && !hasMore && loaded >= 50

/**
 * The view the address asks for. No chip is the opening preset (late); `all`
 * lists everyone. Links written for the old chips keep working.
 */
export function accountsViewOf(search: AccountsSearch) {
  const chip = search.chip === 'promised' ? ('promised' as const) : search.chip === undefined || search.chip === 'late' ? ('late' as const) : ('all' as const)
  const show =
    search.show ??
    (search.chip === 'owes' ? 'owes' : search.chip === 'previous' ? 'previousDues' : search.chip === 'agreement' ? 'onAgreement' : search.flag === 'over60' ? 'over60' : search.flag === 'never_paid' ? 'neverPaid' : undefined)
  // A link that names a filter and no preset means the whole list, narrowed.
  return { chip: search.chip === undefined && (show || search.flag) ? ('all' as const) : chip, show, grade: search.grade, status: search.status, order: search.order }
}

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The roster statuses a row names; `active` is the default and says nothing. */
const NAMED_STUDENT_STATUSES = ['inactive', 'pending', 'graduated', 'transferred', 'withdrawn', 'suspended'] as const
const namedStudentStatus = (a: Pick<StudentAccount, 'studentStatus'>): (typeof NAMED_STUDENT_STATUSES)[number] | null =>
  (NAMED_STUDENT_STATUSES as readonly string[]).includes(a.studentStatus ?? '') ? (a.studentStatus as (typeof NAMED_STUDENT_STATUSES)[number]) : null

export interface AccountRow {
  account: StudentAccount
  name: string
  grade?: string
  /** The balance: open invoices, previous dues and anything else it holds. */
  owed: number
  previous: number
  /** What is past due (`overdueAmount`, edforge#1612); null from a server that does not send it. */
  late: number | null
  /** Days since the oldest open invoice fell due; null when the server does not send it. */
  daysLate: number | null
  /** Who to call (`include=payerContact`): null = no one can be contacted, undefined = not read. */
  contact: PayerContact | null | undefined
}

export function accountRow(a: StudentAccount): AccountRow {
  return {
    account: a,
    name: a.studentFullName || a.studentName || '',
    grade: a.gradeLevel,
    owed: roundMoney(a.balance),
    previous: roundMoney(Math.max(0, a.openingBalanceRemaining ?? 0)),
    late: typeof a.overdueAmount === 'number' ? roundMoney(a.overdueAmount) : null,
    daysLate: typeof a.daysLate === 'number' ? a.daysLate : null,
    contact: a.payerContact,
  }
}

/** The loaded rows in the Grade asked for, and every grade among them. Search matches are ordered here, most owed first. */
export function loadedAccountsView(
  accounts: readonly StudentAccount[],
  grade: string | undefined,
  compareGrades: (a: string, b: string) => number,
  { ranked = false }: { ranked?: boolean } = {},
): { rows: AccountRow[]; grades: string[] } {
  const all = accounts.map(accountRow)
  const picked = grade ? all.filter((r) => r.grade === grade) : all
  // A ranked list keeps the server's order.
  const rows = ranked ? picked : picked.sort((x, y) => y.owed - x.owed || x.name.localeCompare(y.name))
  const grades = [...new Set(all.map((r) => r.grade).filter((g): g is string => !!g))].sort(compareGrades)
  return { rows, grades }
}

/** "Graduated", "Withdrawn", …: the student's roster status when it is not active; null otherwise. */
export function statusLabel(t: Translate, r: Pick<AccountRow, 'account'>): string | null {
  const s = namedStudentStatus(r.account)
  return s ? t(`accountsList.studentStatus.${s}`) : null
}
