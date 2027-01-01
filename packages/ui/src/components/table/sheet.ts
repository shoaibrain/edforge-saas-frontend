/**
 * The table sheet (DT-6, R-49): what fills one table for one persona. The
 * kit's look stays the same everywhere; the sheet decides what the person
 * reading it sees, and the kit draws nothing a sheet leaves out.
 *
 * A sheet answers three questions first (`job`), then names the lead column
 * and at most four more, the phone's three fields, the presets, filters and
 * bulk actions this persona's rights allow, at most one inline action, and
 * what a row tap does. The limits are in the types: a fifth extra column, a
 * fourth phone field or a second inline action does not compile.
 */
import type { ReactNode } from 'react'

export interface SheetColumn<Row> {
  id: string
  /** The column head, sentence case. */
  label: string
  cell: (row: Row) => ReactNode
  /** The value of `sort=` in the address; set it for a sortable column. */
  sortKey?: string
  /** What sorting on the device compares. Needed with `sortKey` unless the server sorts. */
  sortValue?: (row: Row) => string | number
  /** @default 'start' */
  align?: 'start' | 'end'
  /** Secondary words (a guardian, a reference): `text-secondary`, one line. */
  quiet?: boolean
  /** Dropped on iPad and while a quick look or record pane sits beside the grid (the reference's Guardian). */
  besideHidden?: boolean
  /** Shown only from 1180px (the iPad in landscape and up) with nothing beside the grid: a fifth column after the lead. */
  wideOnly?: boolean
}

/** The lead column people scan: a face and name, a period, an amount. */
export interface SheetLead<Row> extends SheetColumn<Row> {
  /** The row's name for its checkbox and its accessible label ("Select Aarav Sharma"). */
  name: (row: Row) => string
}

type Wide<Row> = SheetColumn<Row> & { wideOnly: true }

/** At most four columns after the lead; a fifth only when one of the five is `wideOnly`, in its own place (DT-6). */
export type SheetColumns<Row> =
  | readonly []
  | readonly [SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>]
  | readonly [Wide<Row>, SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, Wide<Row>, SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>, Wide<Row>, SheetColumn<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>, Wide<Row>, SheetColumn<Row>]
  | readonly [SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>, SheetColumn<Row>, Wide<Row>]

/** A phone row: a face, then three fields at most. Phones never get the grid (DT-5). */
export interface SheetPhone<Row> {
  face?: (row: Row) => ReactNode
  title: (row: Row) => ReactNode
  sub?: (row: Row) => ReactNode
  value?: (row: Row) => ReactNode
  /** The record's address: the row is then a link, which a new tab can open. A plain tap still goes through `onOpen`. */
  href?: (row: Row) => string | undefined
}

/** The Cards view (iPad and desktop): who, then a foot line. */
export interface SheetCard<Row> {
  who: (row: Row) => ReactNode
  foot?: (row: Row) => ReactNode
}

export interface SheetChoice {
  /** The value kept in the address. For a descriptor, its code value (Grade 6 → `6`). */
  value: string
  /** The school's word (ED-5). */
  label: string
  /** A status dot before the word, on the alert preset of a screen that draws one. */
  dot?: boolean
}

/**
 * Status presets (DT-1, D-17): one single-valued filter whose choices show as
 * preset buttons with counts. "All" is the absence of a value. Status and
 * lifecycle only, never a long dimension such as grade.
 */
export interface SheetPresets {
  /** The address key the chosen preset is kept under (`status`, `account`). */
  key: string
  /** The label of "everything". */
  all: string
  /** Where "All" sits: first (default), or last where the list leads with what needs doing (Finance: 60+ days late, Late, Due, All). */
  allAt?: 'first' | 'last'
  choices: readonly SheetChoice[]
  /** The one alert preset after a divider (Late, To fix); it carries a status dot. */
  alert?: SheetChoice
  /** Quiet presets after the divider, outside the everyday flow (Drafts, Voided). */
  after?: readonly SheetChoice[]
  /** Presets that are work waiting (Needs review, Late): while one has a count and is not shown, the phone's Show button carries a dot. */
  waiting?: readonly string[]
  /** So many presets that the screen draws a shorter search and closer words, to keep each one whole. */
  tight?: boolean
  /** The presets take their own line and wrap, for a sheet with too many to share one with its filters. */
  wrap?: boolean
}

/** A dropdown filter pill (D-17): grade, class, school, role. */
export interface SheetFilter {
  /** The address key. */
  key: string
  label: string
  /** The words for "no filter" on the pill ("All"). */
  all: string
  choices: readonly SheetChoice[]
}

/** What a bulk action receives: the ids, or everything matching but the unticked ones. */
export type BulkScope = { all: false; ids: string[] } | { all: true; except: string[] }

export interface SheetBulkAction<Row> {
  id: string
  /** The action's words, which may name the count ("Message 3 guardians"). */
  label: (count: number) => string
  icon?: ReactNode
  /** The likely action: the one filled button in the bar. At most one per sheet. */
  primary?: boolean
  /** Destructive: `state-danger-fg` words; the page asks first. */
  danger?: boolean
  /** Why it is off for these rows, or nothing when it can run. */
  disabledReason?: (rows: readonly Row[]) => string | undefined
  run: (rows: readonly Row[], scope: BulkScope) => void
}

/**
 * The one inline row action (DT-6): only when the job is finished from the
 * list ("Resend invite", "Call"). Returns nothing on rows it does not apply to.
 */
export interface SheetAction<Row> {
  id: string
  /** The column's name for screen readers; the head shows nothing. */
  label: string
  cell: (row: Row) => ReactNode
  /** The phone row ends with it too, beside the row's link, where the screen draws it there. */
  onPhone?: boolean
}

/** What a row tap does: open the quick look, push the record, or nothing. */
export type SheetRowTap = 'quick' | 'record' | 'none'

export interface TableSheet<Row> {
  /** `shell.access.admin`: the screen and the persona. */
  id: string
  /** The three questions the sheet answers before any column (DT-6). Not drawn. */
  job: { brings: string; decides: string; next: string }
  /** Names the toolbar, the grid and the selection ("Students"). */
  label: string
  /** Plural, lower case, for the count line and the states ("students"). */
  noun: string
  /** The selection's words when the screen names what is picked ("1 student selected"); default "1 selected". */
  picked?: (count: number) => string
  rowId: (row: Row) => string
  lead: SheetLead<Row>
  columns: SheetColumns<Row>
  phone: SheetPhone<Row>
  card?: SheetCard<Row>
  /** `false` for no search field. `label` names the field (default "Search {label}"); `maxLength` is what the server takes. */
  search: { placeholder: string; label?: string; maxLength?: number } | false
  presets?: SheetPresets
  filters?: readonly SheetFilter[]
  /** Only what this persona's rights allow; no checkbox column without them. */
  bulk?: readonly SheetBulkAction<Row>[]
  action?: SheetAction<Row>
  rowTap: SheetRowTap
  /** The quick look's sections, by name, so a review can read the whole sheet (FS-14 draws them). */
  quickLook?: readonly string[]
}

/** The address keys a sheet reads: the preset's, then each filter's. */
export function sheetFilterKeys(sheet: Pick<TableSheet<unknown>, 'presets' | 'filters'>): string[] {
  return [...(sheet.presets ? [sheet.presets.key] : []), ...(sheet.filters ?? []).map((f) => f.key)]
}

/** The sort keys the sheet's columns offer. */
export function sheetSortKeys<Row>(sheet: Pick<TableSheet<Row>, 'lead' | 'columns'>): string[] {
  return [sheet.lead, ...sheet.columns].flatMap((c) => (c.sortKey ? [c.sortKey] : []))
}

/**
 * What the types cannot say, in plain words; empty when the sheet is sound.
 * Each module's sheet test calls it.
 */
export function sheetProblems<Row>(sheet: TableSheet<Row>): string[] {
  const out: string[] = []
  const ids = [sheet.lead, ...sheet.columns].map((c) => c.id)
  const dup = ids.find((id, i) => ids.indexOf(id) !== i)
  if (dup) out.push(`${sheet.id}: two columns are called "${dup}"`)
  const primaries = (sheet.bulk ?? []).filter((b) => b.primary).length
  if (primaries > 1) out.push(`${sheet.id}: ${primaries} bulk actions are filled; one at most`)
  const keys = sheetFilterKeys(sheet)
  const dupKey = keys.find((k, i) => keys.indexOf(k) !== i)
  if (dupKey) out.push(`${sheet.id}: the address key "${dupKey}" is used twice`)
  const reserved = ['q', 'sel', 'page', 'size', 'sort', 'filters']
  for (const k of keys) if (reserved.includes(k)) out.push(`${sheet.id}: "${k}" is kept for the list itself`)
  if (sheet.presets && sheet.presets.choices.length + (sheet.presets.alert ? 2 : 1) + (sheet.presets.after?.length ?? 0) > 7) out.push(`${sheet.id}: more than seven presets`)
  return out
}
