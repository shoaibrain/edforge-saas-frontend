/**
 * The Credit notes sheet on the shared table (DT-6): the student and the
 * kind, what was granted, what is left to apply, when it is in effect and
 * its state today. The server filters by state and kind; phones get the
 * student, the kind and what is left.
 */
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, StatusWord, Who, type StatusWordTone, type TableSheet } from '@edforge/ui'
import { formatSchoolDate, type SchoolDateOptions } from '@edforge/date-utils'
import type { CreditNote } from '@edforge/types'
import { CREDIT_NOTE_STATUSES, CREDIT_NOTE_TYPES } from '../../../lib/finance'
import { stateOf, type CreditNoteState } from './credit-note-view'
import { SchoolDay } from './SchoolDay'

type T = (key: string, o?: Record<string, unknown>) => string

export interface CreditNotesSheetContext {
  /** Keys under `creditNotes`. */
  k: T
  money: (n: number) => string
  name: (studentId: string) => string | undefined
  today: string
  dates: SchoolDateOptions
}

const TONE: Record<CreditNoteState, StatusWordTone> = { active: 'success', upcoming: 'warning', applied: 'neutral', expired: 'neutral', cancelled: 'neutral' }

function CreditNoteState({ note, today, k }: { note: CreditNote; today: string; k: T }) {
  const s = stateOf(note, today)
  return <StatusWord tone={TONE[s]} label={k(`state.${s}`)} />
}

export function creditNotesSheet(c: CreditNotesSheetContext): TableSheet<CreditNote> {
  const { k } = c
  const name = (n: CreditNote) => c.name(n.studentId) ?? k('table.unnamed')
  const face = (n: CreditNote, size: 'sm' | 'md') => <Avatar decorative name={c.name(n.studentId) || '?'} size={size} src={personPicture('student', n.studentId)} />
  return {
    id: 'finance.credit-notes.accountant',
    job: { brings: 'Every scholarship, grant and fee waiver granted, and what is left of each.', decides: 'Which credit still needs applying to an invoice.', next: 'Apply the credit or cancel the note.' },
    label: k('title'),
    noun: k('noun'),
    rowId: (n) => n.id,
    lead: {
      id: 'student',
      label: k('table.student'),
      name,
      cell: (n) => <Who face={face(n, 'sm')} name={name(n)} sub={k(`types.${n.type}`)} />,
    },
    columns: [
      { id: 'granted', label: k('table.granted'), align: 'end', cell: (n) => <span className="tabular-nums" data-clarity-mask="true">{c.money(n.amount)}</span> },
      { id: 'left', label: k('table.left'), align: 'end', cell: (n) => <span className="font-semibold tabular-nums text-text-primary" data-clarity-mask="true">{c.money(n.remainingAmount)}</span> },
      {
        id: 'inEffect',
        label: k('table.inEffect'),
        quiet: true,
        besideHidden: true,
        cell: (n) => (
          <span className="flex flex-col">
            <SchoolDay value={n.effectiveDate} options={c.dates} />
            <small className="text-phone-footnote text-text-secondary">{n.expiryDate ? k('table.until', { date: formatSchoolDate(n.expiryDate, 'medium', c.dates) }) : k('table.noEnd')}</small>
          </span>
        ),
      },
      { id: 'state', label: k('table.state'), cell: (n) => <CreditNoteState note={n} today={c.today} k={k} /> },
    ],
    phone: {
      face: (n) => face(n, 'md'),
      title: (n) => <span data-clarity-mask="true">{name(n)}</span>,
      sub: (n) => k(`types.${n.type}`),
      value: (n) => (
        <span className="flex flex-col items-end">
          <b className="font-semibold tabular-nums text-text-primary" data-clarity-mask="true">{k('table.leftOf', { left: c.money(n.remainingAmount) })}</b>
          <small className="text-phone-footnote"><CreditNoteState note={n} today={c.today} k={k} /></small>
        </span>
      ),
    },
    card: {
      who: (n) => <Who face={face(n, 'sm')} name={name(n)} sub={k(`types.${n.type}`)} />,
      foot: (n) => (
        <span className="flex w-full items-center justify-between gap-2">
          <span className="font-semibold tabular-nums text-text-primary" data-clarity-mask="true">{k('table.leftOf', { left: c.money(n.remainingAmount) })}</span>
          <CreditNoteState note={n} today={c.today} k={k} />
        </span>
      ),
    },
    search: false,
    presets: { key: 'status', all: k('chips.all'), choices: CREDIT_NOTE_STATUSES.map((s) => ({ value: s, label: k(`status.${s}`) })) },
    filters: [{ key: 'type', label: k('toolbar.type'), all: k('toolbar.anyType'), choices: CREDIT_NOTE_TYPES.map((ty) => ({ value: ty, label: k(`types.${ty}`) })) }],
    rowTap: 'quick',
    quickLook: ['student and kind', 'granted and left', 'in effect', 'approved by', 'applied to invoices', 'apply', 'cancel'],
  }
}
