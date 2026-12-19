/**
 * The Student accounts sheets (F-4c, DT-6): one per viewer on the shared
 * table. The accountant sees who to call: the student, the guardian whose
 * number is the call button, what is owed, how late and the last contact.
 * The principal, admin and vice principal see the plan column instead of
 * the phone. Phones get three things: the student, what is owed and how late.
 */
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, StatusWord, Who, type SheetBulkAction, type SheetColumn, type SheetPresets, type TableSheet } from '@edforge/ui'
import { lateWord } from '../../../lib/finance-words'
import { lastContact, planWords, type AccountRow, type AccountsPersona } from './accounts-view'

type T = (key: string, o?: Record<string, unknown>) => string

export interface AccountsSheetContext {
  persona: AccountsPersona
  t: T
  money: (n: number) => string
  day: (iso: string) => string
  gradeLabel: (g: string) => string
  grades: readonly string[]
  /** edforge#1768: the On a plan preset reads `onAgreement`. */
  contract: boolean
  bulk: readonly SheetBulkAction<AccountRow>[]
}

const face = (r: AccountRow, size: 'sm' | 'md') => <Avatar decorative name={r.name || '?'} size={size} src={personPicture('student', r.account.studentId)} />

/** "45 days late" in its tone, a word and never a chip: every row here is late. */
export function LateWord({ days, t }: { days: number | null; t: T }) {
  const w = lateWord(days, t)
  return <StatusWord form="word" glyph={null} tone={w.tone} label={w.label} />
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

function GuardianCell({ row, t }: { row: AccountRow; t: T }) {
  const c = row.contact
  if (!c) return <span className="text-text-secondary">{t('accountsTable.noGuardian')}</span>
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-text-primary" data-clarity-mask="true">{c.name}</span>
      {c.phone ? (
        <small className="text-phone-footnote leading-4.5">
          <a href={telHref(c.phone)} aria-label={t('accountsTable.call', { name: c.name })} className="-my-1 inline-block whitespace-nowrap py-1 tabular-nums text-tint-ink no-underline hover:underline">
            {c.phone}
          </a>
        </small>
      ) : (
        <small className="text-phone-footnote leading-4.5 text-text-secondary">{t('accountsTable.noPhone')}</small>
      )}
    </span>
  )
}

export function accountsSheet(c: AccountsSheetContext): TableSheet<AccountRow> {
  const { t } = c
  const accountant = c.persona === 'accountant'
  const lead = {
    id: 'student',
    label: t('accountsTable.col.student'),
    name: (r: AccountRow) => r.name,
    cell: (r: AccountRow) => <Who face={face(r, 'sm')} name={r.name} sub={r.grade ? c.gradeLabel(r.grade) : undefined} />,
  }
  const owes: SheetColumn<AccountRow> = { id: 'owes', label: t('accountsTable.col.owes'), align: 'end', cell: (r) => <span className="tabular-nums" data-clarity-mask="true">{c.money(r.owed)}</span> }
  const late: SheetColumn<AccountRow> = { id: 'late', label: t('accountsTable.col.late'), cell: (r) => <LateWord days={r.daysLate} t={t} /> }
  const presets: SheetPresets = accountant
    ? {
        key: 'show',
        all: t('accountsTable.presets.late30'),
        choices: [
          { value: 'promised', label: t('accountsTable.presets.promised') },
          ...(c.contract ? [{ value: 'plan', label: t('accountsTable.presets.plan') }] : []),
          { value: 'owes', label: t('accountsTable.presets.owes') },
          { value: 'everyone', label: t('accountsTable.presets.everyone') },
        ],
      }
    : {
        key: 'show',
        all: t('accountsTable.presets.late60'),
        choices: [
          { value: 'owes', label: t('accountsTable.presets.owes') },
          { value: 'everyone', label: t('accountsTable.presets.everyone') },
        ],
      }
  return {
    id: `finance.accounts.${c.persona}`,
    job: accountant
      ? { brings: 'Families more than 30 days late, with the number to call.', decides: 'Which families to call today.', next: 'Call, remind, note a promise or take a payment.' }
      : { brings: 'Families more than 60 days late and their plans.', decides: 'Who needs the school to step in.', next: 'Remind the guardians.' },
    label: t('accountsTable.title'),
    noun: t('accountsTable.noun'),
    rowId: (r) => r.account.studentId,
    lead,
    columns: accountant
      ? [
          { id: 'guardian', label: t('accountsTable.col.guardian'), besideHidden: true, cell: (r) => <GuardianCell row={r} t={t} /> },
          owes,
          late,
          { id: 'contact', label: t('accountsTable.col.lastContact'), quiet: true, besideHidden: true, cell: (r) => lastContact(r.account, c.day, t) },
        ]
      : [
          owes,
          late,
          {
            id: 'plan',
            label: t('accountsTable.col.plan'),
            cell: (r) => {
              const p = planWords(r.account, c.day, t)
              return <span className="text-text-secondary">{p.text}</span>
            },
          },
        ],
    phone: {
      face: (r) => face(r, 'md'),
      title: (r) => <span data-clarity-mask="true">{r.name}</span>,
      sub: (r) => (r.grade ? c.gradeLabel(r.grade) : undefined),
      value: (r) => (
        <span className="flex flex-col items-end">
          <b className="font-semibold tabular-nums text-text-primary" data-clarity-mask="true">{c.money(r.owed)}</b>
          <small className="text-phone-footnote"><LateWord days={r.daysLate} t={t} /></small>
        </span>
      ),
    },
    card: {
      who: (r) => <Who face={face(r, 'sm')} name={r.name} sub={r.grade ? c.gradeLabel(r.grade) : undefined} />,
      foot: (r) => (
        <span className="flex w-full items-center justify-between gap-2">
          <b className="font-semibold tabular-nums text-text-primary" data-clarity-mask="true">{c.money(r.owed)}</b>
          <LateWord days={r.daysLate} t={t} />
        </span>
      ),
    },
    // Design gap: the approved screen says "Name or guardian", but the accounts search (edforge finance-search
    // matchStudents) matches a student's name or number only, so the field says what it finds.
    search: { placeholder: t('accountsTable.search'), maxLength: 100 },
    presets,
    filters: [{ key: 'grade', label: t('accountsTable.class'), all: t('accountsTable.all'), choices: c.grades.map((g) => ({ value: g, label: c.gradeLabel(g) })) }],
    bulk: c.bulk,
    rowTap: 'quick',
    quickLook: accountant ? ['owes and how late', 'family', 'oldest unpaid', 'last paid', 'plan', 'last contact', 'guardian', 'take payment', 'note a promise'] : ['owes and how late', 'family', 'oldest unpaid', 'last paid', 'plan', 'last contact', 'guardian', 'remind'],
  }
}
