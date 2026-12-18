/**
 * "Download this class's sheet" (AC-10): the ledger as a CSV a spreadsheet
 * opens, one row per student with their number and a column per part, the
 * marks already in filled. Bring marks in reads the same shape back.
 */
import type { LedgerPart, LedgerRow } from './ledger-model'

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export function markSheetFile(rows: readonly LedgerRow[], parts: readonly LedgerPart[], head: { student: string; number: string }): string {
  const lines = [[head.student, head.number, ...parts.map((p) => `${p.label} /${p.full}`)]]
  for (const r of rows) lines.push([r.name, r.number ?? '', ...parts.map((p) => r.cells.find((c) => c.code === p.code)?.text ?? '')])
  return `\uFEFF${lines.map((l) => l.map(cell).join(',')).join('\r\n')}\r\n`
}
