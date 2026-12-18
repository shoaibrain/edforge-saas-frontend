import { describe, expect, it } from 'vitest'
import { guessColumns, matchRows, readSheetRows } from '../mark-sheet-read'

const parts = [
  { code: 'TH', label: 'Theory', full: 75 },
  { code: 'PR', label: 'Practical', full: 25 },
]
const words = { name: ['Student', 'name'], number: ['Student number'] }
const roster = [
  { id: 'a', name: 'Asha Rai', number: 'S-1' },
  { id: 'b', name: 'Bikash Thapa', number: 'S-2' },
  { id: 'c', name: 'Chandra Gurung' },
]

describe('mark-sheet-read', () => {
  it('matches columns by heading, whatever their order', () => {
    expect(guessColumns(['Practical /25', 'Student number', 'Student', 'Theory /75'], parts, words)).toEqual({ name: 2, number: 1, parts: { TH: 3, PR: 0 } })
    expect(guessColumns(['Name', 'Marks'], [parts[0]!], words)).toEqual({ name: 0, number: null, parts: { TH: 1 } })
  })

  it('finds each student by number, then by full name, and names the first thing wrong with a row', () => {
    const cols = { name: 0, number: 1, parts: { TH: 2, PR: 3 } }
    const rows = matchRows(
      [
        ['Student', 'Student number', 'Theory', 'Practical'],
        ['Someone Else', 'S-1', '60', '20'],
        ['bikash  thapa', '', '80', '10'],
        ['Chandra Gurung', '', '40.3', ''],
        ['Nobody', '', '10', '10'],
        ['Asha Rai', '', '50', '20'],
      ],
      cols,
      roster,
      parts,
    )
    expect(rows.map((r) => [r.rowNumber, r.id, r.problem])).toEqual([
      [2, 'a', null],
      [3, 'b', { code: 'TH', kind: 'over' }],
      [4, 'c', { code: 'TH', kind: 'half' }],
      [5, null, { code: 'name', kind: 'unmatched' }],
      [6, 'a', { code: 'name', kind: 'twice' }],
    ])
    expect(rows[0]!.values).toEqual({ TH: '60', PR: '20' })
  })

  it('reads the first sheet of a CSV file as rows of text, skipping blank rows', async () => {
    const file = new File(['Student,Theory\nAsha Rai,60\n,\nBikash Thapa,45.5\n'], 'marks.csv', { type: 'text/csv' })
    expect(await readSheetRows(file)).toEqual([
      ['Student', 'Theory'],
      ['Asha Rai', '60'],
      ['Bikash Thapa', '45.5'],
    ])
  })
})
