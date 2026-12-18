/**
 * Reading what the school brings: an Excel or CSV file (xlsx is loaded only
 * when a file comes, so the page stays light on a slow network) or cells
 * pasted from Google Sheets (tab-separated). Never writes anything.
 */
import type { SheetData } from './import'

export interface SheetTab extends SheetData {
  name: string
}

export type ReadProblem = 'password' | 'format' | 'empty'

export class FileReadError extends Error {
  constructor(readonly problem: ReadProblem) {
    super(problem)
  }
}

const blank = (row: readonly unknown[]) => row.every((c) => String(c ?? '').trim() === '')

/** A tab's grid as headings and data rows; trailing empty rows dropped. Null when it holds no rows. */
function tabOf(name: string, grid: unknown[][]): SheetTab | null {
  const rows = [...grid]
  while (rows.length && blank(rows[0])) rows.shift()
  while (rows.length && blank(rows[rows.length - 1])) rows.pop()
  const [head, ...cells] = rows
  if (!head || cells.length === 0) return null
  return { name, headers: head.map((h) => String(h ?? '').trim()), cells }
}

/** Every tab of the file that holds rows. */
export async function readWorkbook(file: File): Promise<SheetTab[]> {
  const XLSX = await import('xlsx')
  const csv = /\.(csv|tsv|txt)$/i.test(file.name) || file.type === 'text/csv'
  let book
  try {
    book = csv ? XLSX.read(await file.text(), { type: 'string', raw: true }) : XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false })
  } catch (err) {
    throw new FileReadError(/password|encrypt/i.test(String((err as Error)?.message)) ? 'password' : 'format')
  }
  const tabs = book.SheetNames.flatMap((name) => {
    const sheet = book.Sheets[name]
    if (!sheet) return []
    const tab = tabOf(name, XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: true, raw: true }))
    return tab ? [tab] : []
  })
  if (!tabs.length) throw new FileReadError('empty')
  return tabs
}

/** Cells copied from Google Sheets or Excel: rows by line, cells by tab. */
export function readPasted(text: string): SheetTab {
  const tab = tabOf('', text.replace(/\r\n?/g, '\n').split('\n').map((line) => line.split('\t')))
  if (!tab) throw new FileReadError('empty')
  return tab
}

/** Several tabs as one list: the union of their headings, each row under its own. */
export function joinTabs(tabs: readonly SheetTab[]): SheetTab {
  const key = (h: string) => h.trim().toLowerCase()
  const headers: string[] = []
  for (const t of tabs) for (const h of t.headers) if (h && !headers.some((x) => key(x) === key(h))) headers.push(h)
  const cells = tabs.flatMap((t) => t.cells.map((row) => headers.map((h) => {
    const i = t.headers.findIndex((x) => key(x) === key(h))
    return i >= 0 ? row[i] : ''
  })))
  return { name: tabs.map((t) => t.name).join(', '), headers, cells }
}
