/**
 * The list data view's filter logic (#756 §6.5): within a group the options
 * are OR, across groups they are AND. A group at its reset value filters
 * nothing and shows no chip.
 */
import type { ChoiceOption, FilterSheetSection, FilterValue } from './ChoiceSheets'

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

// ---------------------------------------------------------------------------
// A list's filter groups, and the filter value in the URL
// ---------------------------------------------------------------------------

/**
 * One filter group of a list: its label, its options and what an option
 * keeps. A list declares its groups once; the sheet, the chips, the rows and
 * the live count all read them, so "Show N results" is the count the list
 * then shows (#756 §6.5, §11).
 */
export interface FilterGroup<T> {
  id: string
  label: string
  options: readonly ChoiceOption[]
  match: (item: T, option: string) => boolean
  /** `multi` (default): options are OR. `single`: one option at most, for a server parameter that takes one value. */
  type?: 'single' | 'multi'
}

/** The sheet's sections. A group with no options is left out, so the sheet never offers a group that cannot narrow anything. */
export function filterSections<T>(groups: readonly FilterGroup<T>[]): FilterSheetSection[] {
  return groups.filter((g) => g.options.length > 0).map((g) => ({ id: g.id, label: g.label, type: g.type ?? 'multi', options: g.options }))
}

export function filterMatchers<T>(groups: readonly FilterGroup<T>[]): FilterMatchers<T> {
  return Object.fromEntries(groups.filter((g) => g.options.length > 0).map((g) => [g.id, g.match]))
}

/**
 * The value without anything the sheet does not offer, so a stale link or a
 * group whose options are gone never filters the list without a chip.
 */
export function offeredFilters(value: Readonly<FilterValue>, sections: readonly FilterSheetSection[]): FilterValue {
  const out: FilterValue = {}
  for (const section of sections) {
    const v = value[section.id]
    const list = (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter((o) => section.options.some((opt) => opt.value === o))
    if (list.length === 0) continue
    out[section.id] = section.type === 'single' ? list[0] : list
  }
  return out
}

/** The value as one URL parameter, `class:7a,7b;status:absent`; undefined when nothing is on. */
export function encodeFilters(value: Readonly<FilterValue>): string | undefined {
  const parts = Object.entries(value)
    .map(([id, v]) => [id, (Array.isArray(v) ? v : [v]).filter(Boolean)] as const)
    .filter(([, list]) => list.length > 0)
    .map(([id, list]) => `${encodeURIComponent(id)}:${list.map(encodeURIComponent).join(',')}`)
  return parts.length > 0 ? parts.join(';') : undefined
}

/** The URL parameter back as a value. Anything that does not parse is dropped. */
export function decodeFilters(raw: unknown): FilterValue {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2000) return {}
  const out: FilterValue = {}
  for (const part of raw.split(';')) {
    const at = part.indexOf(':')
    if (at <= 0) continue
    try {
      const id = decodeURIComponent(part.slice(0, at))
      const list = part
        .slice(at + 1)
        .split(',')
        .filter(Boolean)
        .map((o) => decodeURIComponent(o))
      if (list.length > 0) out[id] = list
    } catch {
      // A malformed escape: drop the group.
    }
  }
  return out
}

/** Whether two values filter the same way (order and single/multi form aside). */
export function sameFilters(a: Readonly<FilterValue>, b: Readonly<FilterValue>): boolean {
  return encodeFilters(normalised(a)) === encodeFilters(normalised(b))
}

function normalised(value: Readonly<FilterValue>): FilterValue {
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((id) => {
        const v = value[id]
        return [id, (Array.isArray(v) ? [...v] : [v]).filter(Boolean).sort()]
      }),
  )
}
