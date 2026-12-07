/** Search, Term / Grade / Type pills, sort, By stage or By grade, the status chips that add up, Needs action and the key. */
import { AlertChip, ChipsDivider, ChipsShowing, FilterChips, ListKey, ListKeyTerm, PillSelect, SearchPill, SegmentedControl, type PillSelectOption } from '@edforge/ui'
import type { ExamsSearch } from '../../../lib/exams/search'
import type { ExamsView } from '../../../lib/exams/list-view'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ExamsToolbarProps {
  search: ExamsSearch
  set: (patch: Partial<ExamsSearch>) => void
  view: ExamsView
  termOptions: readonly PillSelectOption[]
  gradeOptions: readonly PillSelectOption[]
  typeOptions: readonly PillSelectOption[]
  showing: string
  bs: boolean
}

export function ExamsToolbar({ search, set, view, termOptions, gradeOptions, typeOptions, showing, bs }: ExamsToolbarProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const chipIds = ['all', 'draft', 'scheduled', 'in_progress', 'closed', 'published'] as const
  const termValue = search.term ?? view.term?.id ?? 'all'
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-full sm:w-48" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined })} placeholder={k('toolbar.search')} label={k('toolbar.searchLabel')} />
        <PillSelect label={k('toolbar.term')} value={termValue} options={termOptions} active={termValue !== 'all'} onChange={(v) => set({ term: v, flag: undefined })} />
        <PillSelect label={k('toolbar.grade')} value={search.grade ?? ''} options={gradeOptions} active={!!search.grade} onChange={(v) => set({ grade: v || undefined })} />
        <PillSelect label={k('toolbar.type')} value={search.type ?? ''} options={typeOptions} active={!!search.type} onChange={(v) => set({ type: v || undefined })} />
        <span className="flex-1" />
        <PillSelect
          label={k('toolbar.sort')}
          value={search.sort ?? 'soonest'}
          options={[
            { value: 'soonest', label: k('toolbar.sortSoonest') },
            { value: 'latest', label: k('toolbar.sortLatest') },
            { value: 'name', label: k('toolbar.sortName') },
          ]}
          onChange={(v) => set({ sort: v === 'soonest' ? undefined : (v as ExamsSearch['sort']) })}
        />
        <SegmentedControl
          aria-label={k('toolbar.group')}
          value={search.group ?? 'stage'}
          onChange={(v) => set({ group: v === 'grade' ? 'grade' : undefined })}
          tabs={[
            { id: 'stage', label: k('toolbar.byStage') },
            { id: 'grade', label: k('toolbar.byGrade') },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips
          label={k('chips.label')}
          chips={chipIds.map((id) => ({ id, label: id === 'all' ? k('chips.all') : t(`examModule.status.${id}`), count: view.chips[id], pressed: !search.flag && (search.chip ?? 'all') === id }))}
          onPick={(id) => set({ chip: id === 'all' ? undefined : (id as ExamsSearch['chip']), flag: undefined })}
        />
        <ChipsDivider />
        <AlertChip label={k('chips.action')} count={view.actionIds.size} pressed={search.flag === 'action'} onClick={() => set({ flag: search.flag === 'action' ? undefined : 'action', chip: undefined })} />
        <ChipsShowing>{showing}</ChipsShowing>
      </div>
      <ListKey
        items={[
          <>
            <ListKeyTerm>{k('key.late')}</ListKeyTerm>
            <b className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('table.endsToday')}</b>
            {k('key.lateText')}
          </>,
        ]}
        end={bs ? k('key.datesBs') : undefined}
      />
    </div>
  )
}
