/**
 * The price sheet as data, and the same sheet as a page to print for
 * families. Shared by the Fee structures page and its print button.
 */
import { appliesToGrade, everyChildPays, feeGroupOf, perBill, sheetCell, yearlyOf, type CatalogEntry, type SheetCell, type SheetPer } from '../../../lib/finance'
import { GROUP_ORDER, type FeesView } from './fees-view'

const PARTS: Record<SheetPer, number> = { year: 1, term: 3, month: 12 }

export interface SheetModel {
  groups: { group: string; optIn: boolean; rows: { name: string; per: string; optIn?: boolean; cells: (SheetCell | null)[] }[] }[]
  totals: number[]
}

export function sheetModel(view: FeesView, grades: readonly string[], per: SheetPer, perLabel: (fee: CatalogEntry) => string): SheetModel {
  const live = view.all.filter((e) => e.fee.isActive && e.standing !== 'test')
  // A sign-up fee stays listed, marked, though no total counts it.
  const shown = live.filter((e) => everyChildPays({ ...e.fee, assignmentMode: undefined }) || feeGroupOf(e.fee) === 'transport')
  const groups = GROUP_ORDER.map((group) => {
    const rows = shown.filter((e) => feeGroupOf(e.fee) === group).map((e) => ({ name: e.fee.name, per: perLabel(e), optIn: group !== 'transport' && e.fee.assignmentMode === 'opt_in', cells: grades.map((g) => sheetCell(e.fee, g, per)) }))
    return { group, optIn: group === 'transport', rows }
  }).filter((g) => g.rows.length > 0)
  // A term's bills carry a quarterly fee once, whole; the rest of the year spreads evenly.
  const paid = live.filter((e) => everyChildPays(e.fee))
  const totals =
    per === 'term'
      ? grades.map((g) => paid.filter((e) => appliesToGrade(e.fee, g)).reduce((n, e) => n + (e.fee.frequency === 'quarterly' ? perBill(e.fee) : yearlyOf(e.fee) / PARTS.term), 0))
      : view.band.cost.map((c) => c.total / PARTS[per])
  return { groups, totals }
}

/** Grade columns that fit across a landscape A4 page. */
const GRADES_ACROSS = 8

/** The grade columns, split evenly into as many tables as the paper needs. */
function gradeBlocks(count: number): [number, number][] {
  const blocks = Math.max(1, Math.ceil(count / GRADES_ACROSS))
  const size = Math.ceil(count / blocks)
  return Array.from({ length: blocks }, (_, i) => [i * size, Math.min(count, (i + 1) * size)])
}

/** The sheet as a standalone page for families, printed from a new window. */
export function printFeeSchedule(input: { title: string; subtitle: string; schoolName?: string; model: SheetModel; grades: readonly string[]; gradeLabel: (g: string) => string; money: (n: number) => string; labels: { fee: string; perYear: (a: string) => string; perQuarter?: (a: string) => string; none: string; total: string; optIn: string; group: (g: string) => string; note: string } }): boolean {
  const { model, grades, gradeLabel, money, labels } = input
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
  // An amount never breaks between its currency and its figure.
  const amount = (n: number) => money(n).replace(/ /g, '\u00a0')
  const cell = (c: SheetCell | null) => (c === null ? '—' : c.quarter && labels.perQuarter ? labels.perQuarter(amount(c.amount)) : c.whole ? labels.perYear(amount(c.amount)) : amount(c.amount))
  // The total is the last row of its table: a table foot would repeat it on every page.
  const table = ([from, to]: [number, number]) => {
    const head = `<tr><th>${esc(labels.fee)}</th>${grades.slice(from, to).map((g) => `<th>${esc(gradeLabel(g))}</th>`).join('')}</tr>`
    const body = model.groups
      .map((g) => `<tr class="grp"><th colspan="${to - from + 1}">${esc(labels.group(g.group))}${g.optIn ? ` · ${esc(labels.optIn)}` : ''}</th></tr>` + g.rows.map((r) => `<tr><th>${esc(r.name)}<small>${esc(r.per)}${r.optIn ? ` · ${esc(labels.optIn)}` : ''}</small></th>${r.cells.slice(from, to).map((c) => `<td>${esc(cell(c))}</td>`).join('')}</tr>`).join(''))
      .join('')
    const total = `<tr class="tot"><th>${esc(labels.total)}</th>${model.totals.slice(from, to).map((n) => `<td>${esc(amount(Math.round(n)))}</td>`).join('')}</tr>`
    return `<table><colgroup><col class="name">${'<col>'.repeat(to - from)}</colgroup><thead>${head}</thead><tbody>${body}${total}</tbody></table>`
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(input.title)}</title><style>
body{font:12px/1.4 system-ui,sans-serif;margin:24px;color:#111}h1{font-size:18px;margin:0}p{margin:4px 0 16px;color:#555}.school{margin:0 0 2px;font-size:14px;font-weight:600;color:#111}
table{border-collapse:collapse;width:100%;table-layout:fixed}table+table{margin-top:16px}col.name{width:22%}tr{break-inside:avoid}tr.grp{break-after:avoid}
th,td{border:1px solid #ccc;padding:4px 6px;text-align:right;overflow-wrap:break-word}
th:first-child{text-align:left}small{display:block;color:#666;font-weight:400}tr.grp th{background:#f3f3f3;text-align:left}tr.tot{font-weight:700;background:#faf3dc}
.note{margin-top:12px;color:#555}@page{size:landscape;margin:12mm}@media print{body{margin:0}}</style></head><body>
${input.schoolName ? `<p class="school">${esc(input.schoolName)}</p>` : ''}<h1>${esc(input.title)}</h1><p>${esc(input.subtitle)}</p>${gradeBlocks(grades.length).map(table).join('')}<p class="note">${esc(labels.note)}</p>
</body></html>`
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.open()
  w.document.write(html)
  w.document.close()
  // Printed from here, not by a script in the page: the popup inherits this
  // page's CSP, which has no inline script.
  const print = () => {
    w.focus()
    w.print()
  }
  if (w.document.readyState === 'complete') print()
  else w.onload = print
  return true
}
