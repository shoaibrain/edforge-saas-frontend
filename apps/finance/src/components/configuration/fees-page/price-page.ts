/**
 * One page of prices for families: what every student pays, what new students
 * pay and what a family can choose. Grades that pay the same share a column.
 * No student counts, and no year total: the server doesn't say which months
 * the school bills.
 */
import { appliesToGrade, perBill, type CatalogEntry } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'
import { monthlyTuition } from './grade-fees'

export interface PriceRow {
  label: string
  /** One per column; null where the grades don't pay it. */
  cells: (number | null)[]
}

export interface PricePage {
  columns: string[][]
  rows: PriceRow[]
}

export function pricePage(entries: readonly CatalogEntry[], grades: readonly string[], label: (kind: 'tuition' | 'every' | 'new' | 'choose', entry?: CatalogEntry) => string): PricePage {
  const live = entries.filter((e) => e.fee.isActive && e.standing !== 'test' && !e.fee.amountVaries).sort((a, b) => a.fee.name.localeCompare(b.fee.name))
  const kind = ({ fee }: CatalogEntry) => (fee.assignmentMode === 'opt_in' ? 'choose' : fee.autoApplyOnEnrollment || fee.enrollmentTypes?.length ? 'new' : 'every')
  const isMonthlyTuition = (e: CatalogEntry) => e.fee.feeType === 'tuition' && e.fee.frequency === 'monthly' && kind(e) === 'every'
  const amountIn = (e: CatalogEntry, g: string) => (appliesToGrade(e.fee, g) ? perBill(e.fee) : null)

  const rows: { label: string; of: (g: string) => number | null }[] = []
  if (live.some(isMonthlyTuition)) rows.push({ label: label('tuition'), of: (g) => monthlyTuition(live, g) || null })
  for (const k of ['every', 'new', 'choose'] as const) {
    // One line per fee name: a school that names one fee per grade band reads it once.
    const lines = new Map<string, CatalogEntry[]>()
    for (const e of live.filter((x) => kind(x) === k && !isMonthlyTuition(x))) {
      const text = label(k, e)
      lines.set(text, [...(lines.get(text) ?? []), e])
    }
    for (const [text, list] of lines) {
      rows.push({
        label: text,
        of: (g) => {
          const own = list.map((e) => amountIn(e, g)).filter((n): n is number => n !== null)
          return own.length ? roundMoney(own.reduce((a, b) => a + b, 0)) : null
        },
      })
    }
  }

  const columns: string[][] = []
  let last = ''
  for (const g of grades) {
    const same = JSON.stringify(rows.map((r) => r.of(g)))
    if (same === last) columns[columns.length - 1]!.push(g)
    else columns.push([g])
    last = same
  }
  return { columns, rows: rows.map((r) => ({ label: r.label, cells: columns.map((c) => r.of(c[0]!)) })) }
}

/** A row every column pays alike is printed once across them. */
export const oneForAll = (row: PriceRow) => row.cells.length > 1 && row.cells.every((c) => c === row.cells[0])

/** The head of the page: what the school's branding says, or only its name. */
export interface Letterhead {
  name?: string
  lines: string[]
  logoUrl?: string
}

export function printPricePage(input: { title: string; letterhead: Letterhead; head: string; columns: string[]; rows: PriceRow[]; money: (n: number) => string; note?: string }): boolean {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)
  const cell = (n: number | null) => esc(n === null ? '—' : input.money(n))
  const { name, lines, logoUrl } = input.letterhead
  const body = input.rows
    .map((r) => `<tr><th>${esc(r.label)}</th>${oneForAll(r) ? `<td colspan="${r.cells.length}">${cell(r.cells[0]!)}</td>` : r.cells.map((n) => `<td>${cell(n)}</td>`).join('')}</tr>`)
    .join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(input.title)}</title><style>
body{font:13px/1.5 system-ui,sans-serif;margin:32px;color:#111}h1{font-size:19px;margin:0}p{margin:12px 0 16px;color:#555}.where{color:#555;font-size:12px}.logo{display:block;height:56px;max-width:160px;object-fit:contain;margin:0 0 6px}
table{border-collapse:collapse;width:100%}th,td{border-top:1px solid #ddd;padding:8px 0 8px 14px;text-align:right;font-weight:400;font-variant-numeric:tabular-nums}
th:first-child{text-align:left;padding-left:0}thead th{border:0;color:#555}tr{break-inside:avoid}@page{margin:14mm}@media print{body{margin:0}}</style></head><body>
${logoUrl ? `<img class="logo" src="${esc(logoUrl)}" alt="">` : ''}<h1>${esc(name || input.title)}</h1>${lines.map((l) => `<div class="where">${esc(l)}</div>`).join('')}<p>${esc(input.title)}</p>
<table><thead><tr><th>${esc(input.head)}</th>${input.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>${input.note ? `<p>${esc(input.note)}</p>` : ''}
</body></html>`
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.open()
  w.document.write(html)
  w.document.close()
  // Printed from here, not by a script in the page: the popup inherits this page's CSP, which has no inline script.
  const print = () => {
    w.focus()
    w.print()
  }
  if (w.document.readyState === 'complete') print()
  else w.onload = print
  return true
}
