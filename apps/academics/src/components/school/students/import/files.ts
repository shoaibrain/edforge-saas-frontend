export interface Sheet {
  /** The tab's name; empty for pasted cells. */
  tab: string
  headers: string[]
  cells: unknown[][]
}

export interface Book {
  name: string
  sheets: Sheet[]
}

const blank = (row: readonly unknown[]) => row.every((c) => String(c ?? '').trim() === '')

/** A header row and at least one row under it, or nothing. */
export function toSheet(tab: string, all: unknown[][]): Sheet | null {
  const [head, ...cells] = all
  while (cells.length && blank(cells[cells.length - 1])) cells.pop()
  if (!head || blank(head) || cells.length === 0) return null
  return { tab, headers: head.map((h) => String(h ?? '').trim()), cells }
}

/** Every tab of the workbook that has rows. */
export async function readBook(file: File): Promise<Book> {
  // SheetJS is ~100 KB gzipped: fetched when a file is chosen, not with the page.
  const XLSX = await import('xlsx')
  // `raw`: a CSV's text stays text, so SheetJS never guesses which number of 03/09/2014 is the month.
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true, cellDates: false })
  const sheets = book.SheetNames.flatMap((tab) => {
    const sheet = book.Sheets[tab]
    if (!sheet) return []
    return toSheet(tab, XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', blankrows: true, raw: true })) ?? []
  })
  if (!sheets.length) throw new Error('empty')
  return { name: file.name, sheets }
}

/** Cells copied from a spreadsheet: one row a line, tabs between cells. */
export function readPasted(name: string, clip: string): Book {
  const sheet = toSheet('', clip.replace(/\r/g, '').split('\n').map((line) => line.split('\t')))
  if (!sheet) throw new Error('empty')
  return { name, sheets: [sheet] }
}
