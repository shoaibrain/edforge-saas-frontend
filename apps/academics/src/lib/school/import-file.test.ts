import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { FileReadError, joinTabs, readPasted, readWorkbook } from './import-file'

function workbook(tabs: Record<string, unknown[][]>, name = 'students-2083.xlsx'): File {
  const wb = XLSX.utils.book_new()
  for (const [tab, rows] of Object.entries(tabs)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), tab)
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer], name)
}

describe('reading a file', () => {
  it('reads every tab that holds rows, headings first', async () => {
    const tabs = await readWorkbook(
      workbook({
        'Class 1': [['Name', 'DOB'], ['Aayusha Rai', '2071/04/12'], ['', '']],
        Notes: [['Only a heading']],
        'Class 2': [['Name', 'DOB'], ['Bibek Thapa', '2070/01/02']],
      }),
    )
    expect(tabs.map((t) => [t.name, t.headers, t.cells.length])).toEqual([
      ['Class 1', ['Name', 'DOB'], 1],
      ['Class 2', ['Name', 'DOB'], 1],
    ])
  })
  it('reads a CSV file as text', async () => {
    const [tab] = await readWorkbook(new File(['Name,DOB\nAayusha Rai,2071/04/12\n'], 'list.csv', { type: 'text/csv' }))
    expect(tab.cells).toEqual([['Aayusha Rai', '2071/04/12']])
  })
  it('says why a file has nothing to read', async () => {
    await expect(readWorkbook(workbook({ Sheet1: [['Name']] }))).rejects.toEqual(new FileReadError('empty'))
  })
})

describe('pasted cells and several tabs', () => {
  it('reads tab-separated cells from Google Sheets', () => {
    expect(readPasted('Name\tClass\r\nAayusha Rai\t7 A\n')).toEqual({ name: '', headers: ['Name', 'Class'], cells: [['Aayusha Rai', '7 A']] })
    expect(() => readPasted('Name\tClass')).toThrow(FileReadError)
  })
  it('joins tabs under the union of their headings', () => {
    const joined = joinTabs([
      { name: 'A', headers: ['Name', 'Class'], cells: [['Aayusha', '7 A']] },
      { name: 'B', headers: ['name', 'DOB'], cells: [['Bibek', '2070/01/02']] },
    ])
    expect(joined).toEqual({ name: 'A, B', headers: ['Name', 'Class', 'DOB'], cells: [['Aayusha', '7 A', ''], ['Bibek', '', '2070/01/02']] })
  })
})
