/**
 * useListFilters — the state behind one list's data view (#756 §6.5): the
 * sheet's sections from the list's groups, the applied value limited to what
 * the sheet offers, one chip per chosen option, and the rows that pass. The
 * list owns where the value lives (its URL); this hook owns everything the
 * toolbar, the sheet and the empty state read from it, so every list wires
 * them the same way.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import type { ChoiceOption, FilterSheetSection, FilterValue } from './ChoiceSheets'
import { appliedFilters, applyFilters, filterMatchers, filterSections, offeredFilters, removeFilter, type AppliedFilter, type FilterGroup } from './filters'

function chosen(raw: Readonly<FilterValue>, id: string): string[] {
  const v = raw[id]
  return v === undefined ? [] : Array.isArray(v) ? v : [v]
}

/**
 * The list's groups, with every option already applied kept in its group.
 * Lists build options from the rows on screen, so a search can narrow an
 * applied option out of its group. Dropping it then would also drop its chip
 * and let rows through that do not match. An option the list has offered
 * before keeps its label here; one it never offered (a stale link) is still
 * dropped.
 */
function keepApplied<T>(groups: readonly FilterGroup<T>[], raw: Readonly<FilterValue>, labels: Map<string, Map<string, string>>): FilterGroup<T>[] {
  return groups.map((group) => {
    let known = labels.get(group.id)
    if (!known) labels.set(group.id, (known = new Map()))
    for (const option of group.options) known.set(option.value, option.label)
    const missing: ChoiceOption[] = chosen(raw, group.id)
      .filter((value) => !group.options.some((o) => o.value === value) && known.has(value))
      .map((value) => ({ value, label: known.get(value)! }))
    return missing.length === 0 ? group : { ...group, options: [...group.options, ...missing] }
  })
}

export interface ListFilters<T> {
  sections: FilterSheetSection[]
  /** The applied value, limited to the options the sheet offers. */
  value: FilterValue
  chips: AppliedFilter[]
  /** True when at least one filter is on. */
  on: boolean
  /** The sheet. */
  open: boolean
  openSheet: () => void
  closeSheet: () => void
  /** The sheet's Done and "Show N results". */
  apply: (next: FilterValue) => void
  /** A chip's ×. */
  remove: (chipId: string) => void
  /** The items that pass `value`, or a draft's value for the live count. */
  filter: <U extends T>(items: readonly U[], value?: Readonly<FilterValue>) => U[]
}

export function useListFilters<T>(groups: readonly FilterGroup<T>[], raw: Readonly<FilterValue>, onChange: (next: FilterValue) => void): ListFilters<T> {
  const [open, setOpen] = useState(false)
  const labels = useRef(new Map<string, Map<string, string>>())
  const kept = useMemo(() => keepApplied(groups, raw, labels.current), [groups, raw])
  const sections = useMemo(() => filterSections(kept), [kept])
  const matchers = useMemo(() => filterMatchers(kept), [kept])
  const value = useMemo(() => offeredFilters(raw, sections), [raw, sections])
  const chips = useMemo(() => appliedFilters(sections, value), [sections, value])
  const filter = useCallback(<U extends T>(items: readonly U[], v: Readonly<FilterValue> = value) => applyFilters(items, offeredFilters(v, sections), matchers), [value, sections, matchers])
  return {
    sections,
    value,
    chips,
    on: chips.length > 0,
    open,
    openSheet: () => setOpen(true),
    closeSheet: () => setOpen(false),
    apply: (next) => onChange(offeredFilters(next, sections)),
    remove: (chipId) => onChange(removeFilter(value, chipId)),
    filter,
  }
}
