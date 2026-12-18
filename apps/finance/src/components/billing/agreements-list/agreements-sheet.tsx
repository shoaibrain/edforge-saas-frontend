/**
 * The Agreements sheet on the shared table (DT-6): the agreement and its
 * payer, the children, the term on the school year with today marked, what
 * was agreed and what is owed, and the standing. Cards keep the term bar,
 * so the term map lives on as the Cards view. Phones get the agreement, the
 * children and the agreed money with its standing.
 */
import { personPicture } from '@edforge/ui/avatar'
import { Avatar, StatusWord, Who, type SheetColumn, type StatusWordTone, type TableSheet } from '@edforge/ui'
import { TermBar } from '../agreements-shared/TermBar'
import { termTone } from '../agreements-shared/term-tone'
import type { AgreementRow } from './agreement-view'
import { firstNames, standingLabel, type StandingTone } from './standing-label'

type T = (key: string, o?: Record<string, unknown>) => string

export interface AgreementsSheetContext {
  /** Keys under `agreementsList`. */
  k: T
  money: (n: number) => string
  day: (iso: string) => string
  fees: readonly { value: string; label: string }[]
}

const TONE: Record<StandingTone, StatusWordTone> = { teal: 'success', gold: 'warning', orange: 'warning', red: 'danger', grey: 'neutral' }

function Faces({ row, size }: { row: AgreementRow; size: 'sm' | 'md' }) {
  return (
    <span className="flex flex-none -space-x-2">
      {row.kids.slice(0, size === 'sm' ? 2 : 1).map((kid) => (
        <Avatar decorative key={kid.studentId} name={kid.name || '?'} size={size} src={personPicture('student', kid.studentId)} className="ring-2 ring-background-secondary" />
      ))}
    </span>
  )
}

function Standing({ row, k }: { row: AgreementRow; k: T }) {
  const st = standingLabel(row, k)
  return <StatusWord tone={TONE[st.tone]} label={st.text} />
}

function Term({ row, day, k }: { row: AgreementRow; day: (iso: string) => string; k: T }) {
  const a = row.agreement
  const s = row.standing
  const left = s.standing === 'draft' || s.standing === 'upcoming' ? k('table.startsOn', { date: day(a.effectiveFrom) }) : s.standing === 'ended' ? `${day(a.effectiveFrom)} – ${day(a.effectiveTo)}` : k('table.daysLeft', { count: s.daysLeft })
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <TermBar term={row.term} tone={termTone(s.standing, s.ending)} label={`${day(a.effectiveFrom)} – ${day(a.effectiveTo)}`} />
      <small className={s.ending ? 'text-phone-footnote font-semibold text-state-warning-fg' : 'text-phone-footnote text-text-secondary'}>{left}</small>
    </span>
  )
}

function Owed({ row, money, k }: { row: AgreementRow; money: (n: number) => string; k: T }) {
  if (row.outstanding > 0 && row.standing.standing !== 'ended')
    return <small className={row.standing.behind ? 'text-phone-footnote font-semibold text-state-danger-fg' : 'text-phone-footnote font-semibold text-state-warning-fg'}>{k('table.owed', { owed: money(row.outstanding) })}</small>
  if (row.billed > 0) return <small className="text-phone-footnote text-text-secondary">{k('table.paidOf', { collected: money(row.collected), billed: money(row.billed) })}</small>
  return <small className="text-phone-footnote text-text-secondary">{k('table.nothingBilled')}</small>
}

export function agreementsSheet(c: AgreementsSheetContext): TableSheet<AgreementRow> {
  const { k } = c
  const agreed: SheetColumn<AgreementRow> = {
    id: 'agreed',
    label: k('table.agreed'),
    align: 'end',
    sortKey: 'agreed',
    sortValue: (r) => r.agreed,
    cell: (r) => (
      <span className="flex flex-col items-end">
        <span className="font-semibold tabular-nums text-text-primary">{c.money(r.agreed)}</span>
        <Owed row={r} money={c.money} k={k} />
      </span>
    ),
  }
  return {
    id: 'finance.agreements.accountant',
    job: { brings: 'Every special price a family agreed, by standing.', decides: 'Which agreement needs approving, billing or a call.', next: 'Open the agreement, take a payment or bill now.' },
    label: k('title'),
    noun: k('noun'),
    rowId: (r) => r.agreement.id,
    lead: {
      id: 'agreement',
      label: k('table.agreement'),
      sortKey: 'title',
      sortValue: (r) => r.agreement.title,
      name: (r) => r.agreement.title,
      cell: (r) => <Who name={r.agreement.title} sub={(r.standing.test ? [k('table.test')] : [r.agreement.payer?.name, r.agreement.payer?.phone]).filter(Boolean).join(' · ') || undefined} />,
    },
    columns: [
      {
        id: 'children',
        label: k('table.children'),
        cell: (r) => <Who face={<Faces row={r} size="sm" />} name={firstNames(r, k('table.unnamed'))} sub={k('table.children', { count: r.kids.length })} />,
      },
      { id: 'term', label: k('table.term'), besideHidden: true, sortKey: 'ends', sortValue: (r) => r.agreement.effectiveTo, cell: (r) => <Term row={r} day={c.day} k={k} /> },
      agreed,
      { id: 'standing', label: k('table.standing'), cell: (r) => <Standing row={r} k={k} /> },
    ],
    phone: {
      face: (r) => <Faces row={r} size="md" />,
      title: (r) => r.agreement.title,
      sub: (r) => firstNames(r, k('table.unnamed')),
      value: (r) => (
        <span className="flex flex-col items-end">
          <b className="font-semibold tabular-nums text-text-primary">{c.money(r.agreed)}</b>
          <small className="text-phone-footnote"><Standing row={r} k={k} /></small>
        </span>
      ),
    },
    card: {
      who: (r) => <Who face={<Faces row={r} size="sm" />} name={r.agreement.title} sub={firstNames(r, k('table.unnamed'))} />,
      foot: (r) => (
        <span className="flex w-full flex-col gap-2">
          <Term row={r} day={c.day} k={k} />
          <span className="flex items-center justify-between gap-2">
            <span className="font-semibold tabular-nums text-text-primary">{c.money(r.agreed)}</span>
            <Standing row={r} k={k} />
          </span>
        </span>
      ),
    },
    search: { placeholder: k('toolbar.search'), maxLength: 100 },
    presets: {
      key: 'chip',
      all: k('chips.in_force'),
      choices: [
        { value: 'draft', label: k('chips.draft') },
        { value: 'ended', label: k('chips.ended') },
        { value: 'all', label: k('chips.all') },
      ],
    },
    filters: [{ key: 'fee', label: k('toolbar.fee'), all: k('toolbar.anyFee'), choices: c.fees }],
    rowTap: 'quick',
    quickLook: ['payer and children', 'agreed', 'each child', 'term', 'replaces', 'approved', 'open', 'take payment', 'bill now'],
  }
}
