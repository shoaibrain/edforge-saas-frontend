/**
 * IEMIS register rows for bulk student imports, from a sheet already read
 * (lib/school/import-file.ts reads the file).
 *
 * Normalises the headings to IEMIS column names (case-insensitive,
 * whitespace-tolerant), builds row dicts keyed by those names and reports
 * which columns matched, are missing, or are extra. Pure: per-cell checks and
 * BS dates stay with the backend transformer.
 */

import {
  IEMIS_COLUMN_NAMES,
  IEMIS_REQUIRED_COLUMNS,
  type IemisColumnName,
  type IemisParseResult,
  type IemisRow,
} from './iemis-import.types'

/** A sheet already read (headings and data rows) as an IEMIS register. */
export function iemisRows(fileName: string, headerRow: string[], dataRows: unknown[][]): IemisParseResult {
  // Case-insensitive + whitespace-collapsed match from sheet header → canonical
  // IEMIS column name. `columnMap[<sheet col index>] = canonical name OR null`.
  const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  const canonicalByNormalized = new Map<string, IemisColumnName>()
  for (const col of IEMIS_COLUMN_NAMES) {
    canonicalByNormalized.set(normalize(col), col)
  }
  const columnMap: (IemisColumnName | null)[] = headerRow.map(
    (h) => canonicalByNormalized.get(normalize(h)) ?? null,
  )

  const mappedColumns = Array.from(new Set(columnMap.filter((c): c is IemisColumnName => c !== null)))
  const missingColumns = IEMIS_COLUMN_NAMES.filter((c) => !mappedColumns.includes(c))
  const extraColumns = headerRow.filter((h, i) => h && columnMap[i] === null)
  const missingRequired = IEMIS_REQUIRED_COLUMNS.filter((c) => !mappedColumns.includes(c))

  // Build row dicts. Empty rows (all cells undefined) are dropped.
  const rows: IemisRow[] = []
  for (const rawRow of dataRows) {
    const row: IemisRow = {}
    let anyValue = false
    for (let i = 0; i < columnMap.length; i++) {
      const canonical = columnMap[i]
      if (!canonical) continue
      const cell = rawRow[i]
      if (cell === undefined || cell === null || cell === '') continue
      // xlsx may deliver numbers as numbers; preserve primitive type so the
      // backend transformer can handle them identically to its spec tests.
      row[canonical] = typeof cell === 'number' ? cell : String(cell).trim()
      anyValue = true
    }
    if (anyValue) rows.push(row)
  }

  return {
    fileName,
    rowCount: rows.length,
    rows,
    detectedColumns: headerRow,
    mappedColumns,
    missingColumns,
    extraColumns,
    missingRequired,
  }
}
