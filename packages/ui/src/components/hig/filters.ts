/**
 * The list data view's filter logic (#756 §6.5): within a group the options
 * are OR, across groups they are AND. A group at its reset value filters
 * nothing and shows no chip.
 */
import type { FilterSheetSection, FilterValue } from './ChoiceSheets'

/** For each group, whether an item matches one of its options. */
export type FilterMatchers<T> = Record<string, (item: T, option: string) => boolean>

function picked(value: Readonly<FilterValue>, resetValue: Readonly<FilterValue>, id: string): string[] {
  const v = value[id]
  const list = v === undefined ? [] : Array.isArray(v) ? v : [v]
  const reset = resetValue[id]
  const resetList = reset === undefined ? [] : Array.isArray(reset) ? reset : [reset]
  if (list.length === resetList.length && list.every((x) => resetList.includes(x))) return []
  return list
}

/** The items that pass every group: some option in each narrowed group matches. */
export function applyFilters<T>(items: readonly T[], value: Readonly<FilterValue>, matchers: FilterMatchers<T>, resetValue: Readonly<FilterValue> = {}): T[] {
  const groups = Object.keys(matchers)
    .map((id) => ({ match: matchers[id], options: picked(value, resetValue, id) }))
    .filter((g) => g.options.length > 0)
  return items.filter((item) => groups.every((g) => g.options.some((option) => g.match(item, option))))
}

export interface AppliedFilter {
  /** `${groupId}:${optionValue}` */
  id: string
  label: string
}

/** One chip per chosen option, in the sheet's order. */
export function appliedFilters(sections: readonly FilterSheetSection[], value: Readonly<FilterValue>, resetValue: Readonly<FilterValue> = {}): AppliedFilter[] {
  return sections.flatMap((section) => {
    const options = picked(value, resetValue, section.id)
    return section.options.filter((o) => options.includes(o.value)).map((o) => ({ id: `${section.id}:${o.value}`, label: o.label }))
  })
}

/** The value without one chip: a multi group drops the option, a single group goes back to its reset value. */
export function removeFilter(value: Readonly<FilterValue>, chipId: string, resetValue: Readonly<FilterValue> = {}): FilterValue {
  const at = chipId.indexOf(':')
  const id = chipId.slice(0, at)
  const option = chipId.slice(at + 1)
  const next: FilterValue = { ...value }
  const current = value[id]
  if (Array.isArray(current)) {
    next[id] = current.filter((v) => v !== option)
  } else if (resetValue[id] !== undefined) {
    next[id] = resetValue[id]
  } else {
    delete next[id]
  }
  return next
}
