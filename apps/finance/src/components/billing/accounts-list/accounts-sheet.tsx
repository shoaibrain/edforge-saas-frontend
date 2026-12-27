/**
 * The Accounts table (design 2.0, finance-accounts-accounts). One row per
 * student, as the server pages the accounts. The accountant reads the parent
 * with their phone (the number is the call button); everyone else reads what
 * is owed, how late and the last contact. The design's Plan column waits for
 * payment plans on the server: an agreement is a negotiated fee, not a plan.
 */
import { Avatar, Who, type SheetColumn, type TableSheet } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { statusLabel, type AccountRow } from './accounts-view'
import { PayerPhone } from './PayerPhone'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface AccountsSheetOptions {
  t: Translate
  money: (n: number) => string
  /** A table figure under a column of money: the figure alone, as drawn. */
  figure: (n: number) => string
  day: (iso: string) => string
  gradeLabel: (g: string) => string
  accountant: boolean
  /** The promises view is open: a leader has no pill for it otherwise. */
  promised: boolean
  /** The late threshold of this viewer's opening preset: 30 for the accountant, 60 for the others. */
  lateFrom: number
  grades: readonly string[]
  /** The grade, status and Show filters the server takes (finS6Contracts). */
  contract: boolean
  /** Offered on the late presets, where the server ranks. */
  ranked: boolean
  /** A phone holds every filter in its Show sheet; wider screens keep Grade out and the rest under More. */
  phone: boolean
}

export function lastContact(row: AccountRow, t: Translate, day: (iso: string) => string): string | null {
  const promise = row.account.promise
  if (promise) return t('accountsFamily.promised', { date: day(promise.promisedDate) })
  const notice = row.account.lastNotice
  if (!notice) return null
  const how = notice.channel === 'phone' ? 'called' : notice.channel === 'visit' ? 'visited' : notice.channel === 'other' ? 'contacted' : 'messaged'
  return t(`accountsFamily.${how}`, { date: day(notice.sentAt) })
}

export function accountsSheet(o: AccountsSheetOptions): TableSheet<AccountRow> {
  const k = (key: string, options?: Record<string, unknown>) => o.t(`accountsFamily.${key}`, options)
  const l = (key: string, options?: Record<string, unknown>) => o.t(`accountsList.${key}`, options)
  const face = (r: AccountRow) => <Avatar decorative name={r.name || '?'} src={personPicture('student', r.account.studentId)} size="md" />
  const sub = (r: AccountRow) => [r.grade ? o.gradeLabel(r.grade) : null, statusLabel(o.t, r)].filter(Boolean).join(' · ')
  const name = (r: AccountRow) => r.name || l('table.unnamed')
  const lateWords = (r: AccountRow) =>
    r.daysLate !== null && r.daysLate > 0 ? (
      <span className="whitespace-nowrap font-semibold text-[rgb(var(--state-danger-fg))]">{k('days', { count: r.daysLate })}</span>
    ) : (
      <span className="text-[rgb(var(--text-tertiary))]">—</span>
    )
  const owed = (r: AccountRow) => (
    <>
      <span data-clarity-mask="true" className="whitespace-nowrap tabular-nums">{o.figure(r.owed)}</span>
      {r.previous > 0 && <span className="block whitespace-nowrap text-xs text-[rgb(var(--text-secondary))]">{l('table.inclPrevious', { amount: o.money(r.previous) })}</span>}
    </>
  )
  const parent: SheetColumn<AccountRow> = {
    id: 'parent',
    label: k('col.parent'),
    besideHidden: true,
    cell: (r) => {
      const c = r.contact
      if (!c) return <span className="text-[rgb(var(--text-tertiary))]">{c === null ? l('contact.none') : '—'}</span>
      return (
        <span data-clarity-mask="true" className="flex min-w-0 flex-col">
          <span className="truncate">{c.name}</span>
          <PayerPhone contact={c} studentId={r.account.studentId} className="w-fit whitespace-nowrap text-sm tabular-nums text-tint hover:underline" />
        </span>
      )
    },
  }
  const owes: SheetColumn<AccountRow> = { id: 'owed', label: k('col.owes'), align: 'end', cell: owed }
  const late: SheetColumn<AccountRow> = { id: 'late', label: k('col.late'), cell: lateWords }
  const phoneLate = (r: AccountRow) =>
    r.daysLate !== null && r.daysLate > 0 ? (
      <span className="whitespace-nowrap">
        {lateWords(r)} <span className="text-[rgb(var(--text-secondary))]">{k('lateWord')}</span>
      </span>
    ) : null
  const contact: SheetColumn<AccountRow> = { id: 'contact', label: k('col.contact'), quiet: true, besideHidden: true, cell: (r) => lastContact(r, o.t, o.day) ?? '—' }

  return {
    id: `finance.accounts.${o.accountant ? 'accountant' : 'leader'}`,
    job: { brings: 'Which families to call today, most late first', decides: 'Who to call, message or take a payment from', next: 'Call, take a payment, note a promise, open the account' },
    label: l('title'),
    noun: k('noun'),
    rowId: (r) => r.account.studentId,
    lead: { id: 'student', label: k('col.student'), name, cell: (r) => <Who face={face(r)} name={name(r)} sub={sub(r)} /> },
    columns: o.accountant ? [parent, owes, late, contact] : [owes, late, contact],
    phone: {
      face,
      title: name,
      href: (r) => `/finance/accounts/${encodeURIComponent(r.account.studentId)}`,
      sub,
      value: (r) => (
        <span className="flex flex-col items-end">
          <b data-clarity-mask="true" className="tabular-nums">{o.money(r.owed)}</b>
          <span className="text-sm">{phoneLate(r)}</span>
        </span>
      ),
    },
    card: {
      who: (r) => <Who face={face(r)} name={name(r)} sub={sub(r)} />,
      foot: (r) => (
        <span className="flex items-center justify-between gap-2">
          <b className="tabular-nums">{o.money(r.owed)}</b>
          {lateWords(r)}
        </span>
      ),
    },
    search: { placeholder: k('search') },
    presets: {
      key: 'chip',
      all: k('preset.all'),
      choices: [
        { value: 'late', label: k('preset.late', { count: o.lateFrom }) },
        ...(o.accountant || o.promised ? [{ value: 'promised', label: k('preset.promised') }] : []),
      ],
    },
    filters: [
      { key: 'grade', label: l('toolbar.grade'), all: k('preset.all'), choices: o.grades.map((g) => ({ value: g, label: o.gradeLabel(g) })) },
      ...(o.phone
        ? [
      { key: 'status', label: l('toolbar.status'), all: l('toolbar.enrolled'), choices: [{ value: 'all', label: l('toolbar.anyStatus') }] },
      {
        key: 'show',
        label: l('toolbar.show'),
        all: l('toolbar.showAny'),
        choices: [
          { value: 'owes', label: k('showOwes') },
          ...(o.contract
            ? [
                { value: 'over60', label: l('toolbar.showOver60') },
                { value: 'previousDues', label: l('toolbar.showPreviousDues') },
                { value: 'onAgreement', label: l('toolbar.showOnAgreement') },
                { value: 'neverPaid', label: l('toolbar.showNeverPaid') },
              ]
            : []),
        ],
      },
      ...(o.ranked ? [{ key: 'order', label: l('toolbar.rank'), all: l('toolbar.rankDays'), choices: [{ value: 'amount', label: l('toolbar.rankAmount') }] }] : []),
          ]
        : []),
    ],
    rowTap: 'quick',
  }
}
