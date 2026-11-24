/** Search, pill filters, Invoices or By student, the status chips that add up, and the Late toggle. */
import { useTranslation } from '@edforge/i18n'
import { PillSelect, SearchPill, Tabs, cn, type PillSelectOption } from '@edforge/ui'
import type { InvoicesSearch, StatusChip } from '../../../lib/finance'
import type { InvoicesView } from './invoice-view'

export interface InvoicesToolbarProps {
  search: InvoicesSearch
  set: (patch: Partial<InvoicesSearch>) => void
  view: InvoicesView
  monthOptions: readonly PillSelectOption[]
  gradeOptions: readonly PillSelectOption[]
  termOptions: readonly PillSelectOption[]
  showing: string
  bsDates: boolean
}

const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))] font-semibold'

export function InvoicesToolbar({ search, set, view, monthOptions, gradeOptions, termOptions, showing, bsDates }: InvoicesToolbarProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const chips: Array<{ id: StatusChip | 'all'; label: string }> = [
    { id: 'all', label: k('chips.all') },
    { id: 'draft', label: k('chips.draft') },
    { id: 'open', label: k('chips.open') },
    { id: 'paid', label: k('chips.paid') },
    { id: 'written_off', label: k('chips.written_off') },
  ]
  const active = search.chip ?? 'all'
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-72" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, chip: undefined, late: undefined, status: undefined })} placeholder={k('toolbar.search')} />
        <PillSelect label={k('toolbar.month')} value={search.month ?? 'all'} options={monthOptions} active={!view.searching && !!search.month && search.month !== 'all'} onChange={(v) => set({ month: v, ...(v !== 'all' && { flag: undefined }), sel: undefined })} />
        <PillSelect label={k('toolbar.grade')} value={search.grade ?? ''} options={gradeOptions} active={!!search.grade} onChange={(v) => set({ grade: v || undefined })} />
        {termOptions.length > 1 && <PillSelect label={k('toolbar.term')} value={search.term ?? ''} options={termOptions} active={!!search.term} onChange={(v) => set({ term: v || undefined })} />}
        <span className="flex-1" />
        <PillSelect
          label={k('toolbar.sort')}
          value={search.sort ?? 'late'}
          options={[
            { value: 'late', label: k('toolbar.sortLate') },
            { value: 'due', label: k('toolbar.sortDue') },
            { value: 'owed', label: k('toolbar.sortOwed') },
            { value: 'number', label: k('toolbar.sortNumber') },
          ]}
          onChange={(v) => set({ sort: v === 'late' ? undefined : (v as InvoicesSearch['sort']) })}
        />
        <Tabs
          variant="segmented"
          aria-label={k('toolbar.group')}
          value={search.group ?? 'invoices'}
          onChange={(v) => set({ group: v === 'student' ? 'student' : undefined })}
          tabs={[
            { id: 'invoices', label: k('toolbar.invoices') },
            { id: 'student', label: k('toolbar.byStudent') },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap items-center gap-2">
          {chips.map((c) => {
            const on = active === c.id && !search.status
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)}
                onClick={() => set({ chip: c.id === 'all' ? undefined : c.id, status: undefined, sel: undefined })}
              >
                {c.label} <b className="font-semibold tabular-nums opacity-80">{view.chips[c.id]}</b>
              </button>
            )
          })}
        </div>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-[rgb(var(--border-secondary))]" />
        <button
          type="button"
          aria-pressed={!!search.late}
          className={cn(
            CHIP,
            search.late
              ? 'border-transparent bg-[rgb(var(--crayon-red-soft))] font-semibold text-[rgb(var(--crayon-red-ink))]'
              : 'border-[rgb(var(--crayon-red)/0.6)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--crayon-red-ink))]',
          )}
          onClick={() => set({ late: search.late ? undefined : true, sel: undefined })}
        >
          <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-[rgb(var(--crayon-red))]" />
          {k('chips.late')} <b className="font-semibold tabular-nums">{view.lateCount}</b>
        </button>
        <span className="flex-1" />
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-tertiary))]">
        <span className="inline-flex items-center gap-2">
          <b className="font-bold uppercase tracking-wide">{k('key.paid')}</b>
          <span aria-hidden="true" className="flex h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--crayon-gold-soft))]">
            <span className="block h-full w-3/5 bg-[rgb(var(--crayon-teal))]" />
          </span>
          {k('key.paidText')}
        </span>
        <span className="inline-flex items-center gap-2">
          <b className="font-bold uppercase tracking-wide">{k('key.late')}</b>
          <b className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('table.daysLate', { count: 12 })}</b>
          {k('key.lateText')}
        </span>
        {bsDates && <span className="ml-auto">{k('key.datesBs')}</span>}
      </div>
    </div>
  )
}
