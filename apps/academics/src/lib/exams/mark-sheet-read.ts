/**
 * Bring marks in from a spreadsheet (AC-10, `classes/marks-bring.html`): the
 * file is read here, in the app (the SK-4 kit never reads files). The class's
 * own downloaded sheet comes back with its columns already matched; any other
 * sheet is matched by its headings. Each row finds its student by student
 * number first, then by the full name; nothing is guessed beyond that.
 */
import { parseMark } from './marks'

export interface SheetPart {
  code: string
  label: string
  full: number
}

export interface SheetColumns {
  name: number | null
  number: number | null
  parts: Record<string, number | null>
}

export interface RosterEntry {
  id: string
  name: string
  number?: string
}

type RowProblem = 'unmatched' | 'over' | 'half' | 'twice'

export interface SheetRow {
  /** 1-based row in the file, headings included, as a spreadsheet numbers it. */
  rowNumber: number
  name: string
  number: string
  values: Record<string, string>
  id: string | null
  problem: { code: string; kind: RowProblem } | null
}

const clean = (v: unknown) => String(v ?? '').trim()
const norm = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim()

/** The first sheet of an Excel or CSV file, as rows of text. */
export async function readSheetRows(file: File): Promise<string[][]> {
  const XLSX = await import('xlsx')
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false })
  const first = book.SheetNames[0]
  const sheet = first ? book.Sheets[first] : undefined
  if (!sheet) return []
  const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false, defval: '', raw: false })
  return rows.map((r) => r.map(clean)).filter((r) => r.some(Boolean))
}

/** Which column holds the name, the student number and each part, by its heading. */
export function guessColumns(header: readonly string[], parts: readonly SheetPart[], words: { name: readonly string[]; number: readonly string[] }): SheetColumns {
  const h = header.map(norm)
  const find = (test: (cell: string) => boolean, taken: Set<number>) => {
    const i = h.findIndex((cell, j) => !taken.has(j) && test(cell))
    return i < 0 ? null : i
  }
  const taken = new Set<number>()
  const take = (i: number | null) => (i !== null && taken.add(i), i)
  const number = take(find((c) => words.number.some((w) => c.includes(norm(w))), taken))
  const name = take(find((c) => words.name.some((w) => c === norm(w) || c.startsWith(norm(w))), taken))
  const out: Record<string, number | null> = {}
  for (const p of parts) out[p.code] = take(find((c) => c.startsWith(norm(p.label)), taken))
  if (parts.length === 1 && out[parts[0]!.code] === null) {
    const rest = h.map((_, i) => i).filter((i) => !taken.has(i))
    out[parts[0]!.code] = take(rest[0] ?? null)
  }
  return { name, number, parts: out }
}

/** Each data row with its student and the first thing wrong with it. */
export function matchRows(rows: readonly string[][], cols: SheetColumns, roster: readonly RosterEntry[], parts: readonly SheetPart[]): SheetRow[] {
  const byNumber = new Map(roster.filter((r) => r.number).map((r) => [norm(r.number as string), r.id]))
  const byName = new Map<string, string | null>()
  for (const r of roster) byName.set(norm(r.name), byName.has(norm(r.name)) ? null : r.id)
  const seen = new Set<string>()
  return rows.slice(1).map((row, i): SheetRow => {
    const name = cols.name === null ? '' : clean(row[cols.name])
    const number = cols.number === null ? '' : clean(row[cols.number])
    const values: Record<string, string> = {}
    for (const p of parts) values[p.code] = cols.parts[p.code] == null ? '' : clean(row[cols.parts[p.code] as number])
    const id = (number && byNumber.get(norm(number))) || byName.get(norm(name)) || null
    let problem: SheetRow['problem'] = null
    if (!id) problem = { code: 'name', kind: 'unmatched' }
    else if (seen.has(id)) problem = { code: 'name', kind: 'twice' }
    else
      for (const p of parts) {
        const v = values[p.code] ?? ''
        if (!v) continue
        const { ok } = parseMark(v, p.full)
        if (!ok) {
          problem = { code: p.code, kind: Number(v) > p.full ? 'over' : 'half' }
          break
        }
      }
    if (id) seen.add(id)
    return { rowNumber: i + 2, name, number, values, id, problem }
  })
}
