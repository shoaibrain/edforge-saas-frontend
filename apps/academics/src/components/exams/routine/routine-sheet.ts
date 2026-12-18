/**
 * The routine families get: one row per exam day, one column per
 * grade, the subject in each cell. The plan's preview draws it as a page in
 * warm ink, and Print routine opens it in a print window.
 */
import type { Routine } from '../../../lib/exams/routine'

interface RoutineSheet {
  grades: string[]
  rows: Array<{ date: string; cells: string[] }>
}

export function routineSheet(routine: Pick<Routine, 'days' | 'grades'>): RoutineSheet {
  return {
    grades: routine.grades,
    rows: routine.days.map((d) => ({
      date: d.date,
      cells: routine.grades.map((g) => d.papers.filter((p) => p.grades.includes(g)).map((p) => p.subject).join(', ')),
    })),
  }
}

interface RoutinePrintText {
  school: string
  title: string
  dateHead: string
  gradeHead: (grade: string) => string
  dayLabel: (iso: string) => string
  print: string
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

export function routineHtml(sheet: RoutineSheet, text: RoutinePrintText, lang: string): string {
  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<title>${esc(text.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', 'Noto Sans Devanagari', sans-serif; color: #24211d; margin: 24px; }
  .sheet { max-width: 900px; margin: 0 auto; font-size: 13px; line-height: 18px; }
  .head { text-align: center; margin-bottom: 14px; }
  .school { font-size: 18px; font-weight: 700; }
  .grid { display: grid; width: 100%; font-variant-numeric: tabular-nums; }
  .row { display: contents; }
  .cell { border-bottom: 1px solid #e2ddd5; padding: 6px; }
  .th { font-weight: 600; color: #4d4840; }
  @media print { .no-print { display: none !important; } }
  .no-print { text-align: center; margin: 12px 0; }
  .no-print button { font-size: 13px; padding: 6px 14px; cursor: pointer; }
</style>
</head>
<body>
  <div class="no-print"><button type="button" data-print>${esc(text.print)}</button></div>
  <div class="sheet">
    <div class="head"><div class="school">${esc(text.school)}</div><div>${esc(text.title)}</div></div>
    <div class="grid" role="table" style="grid-template-columns: minmax(9rem, auto) repeat(${sheet.grades.length}, minmax(0, 1fr))">
      <div class="row" role="row"><div class="cell th" role="columnheader">${esc(text.dateHead)}</div>${sheet.grades.map((g) => `<div class="cell th" role="columnheader">${esc(text.gradeHead(g))}</div>`).join('')}</div>
      ${sheet.rows.map((r) => `<div class="row" role="row"><div class="cell" role="rowheader">${esc(text.dayLabel(r.date))}</div>${r.cells.map((c) => `<div class="cell" role="cell">${esc(c)}</div>`).join('')}</div>`).join('')}
    </div>
  </div>
</body>
</html>`
}

/** Opens the routine in a print window; false when the window was blocked. */
export function openRoutinePrint(html: string): boolean {
  const win = window.open('', '_blank', 'width=1000,height=900')
  if (!win) return false
  win.opener = null
  win.document.open()
  win.document.write(html)
  win.document.close()
  const print = () => {
    win.focus()
    win.print()
  }
  win.document.querySelector('[data-print]')?.addEventListener('click', print)
  if (win.document.readyState === 'complete') print()
  else win.onload = print
  return true
}
