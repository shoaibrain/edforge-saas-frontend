/** One ledger row from a typed edit (AC-10), and the class sheet file it downloads as. */
import { describe, expect, it } from 'vitest'
import type { EnrollmentResponseDto } from '@aibrains/shared-types'
import { ledgerParts, ledgerRow, textOf, withText } from '../ledger-model'
import { markSheetFile } from '../mark-sheet-file'

const paper = { maxMarks: 100, passingMarks: 40, components: [{ code: 'theory', label: 'Theory', fullMarks: 75, passMarks: 26.25 }, { code: 'practical', label: 'Practical', fullMarks: 25, passMarks: 10 }] }
const parts = ledgerParts(paper as never, 'Marks')
const kid = { enrollmentId: 'e1', studentId: 's1', studentName: 'Manish Rai' } as EnrollmentResponseDto
const extra = { number: 'SMS-2080-0125', last: 48, kept: false, other: null }

describe('ledger rows', () => {
  it('a paper without parts is one Marks column', () => {
    expect(ledgerParts({ maxMarks: 10, passingMarks: 3.5 } as never, 'Marks')).toEqual([{ code: '', label: 'Marks', full: 10, pass: 3.5 }])
  })

  it('typing keeps each part apart', () => {
    const e = withText(withText(undefined, 'theory', '7'), 'practical', '18')
    expect(textOf(e, 'theory')).toBe('7')
    expect(textOf(e, 'practical')).toBe('18')
  })

  it('grades a complete row, flags the likely typo, and holds a mark over full or off the half-mark steps', () => {
    const row = ledgerRow(kid, { components: { theory: '7', practical: '18' } }, parts, 100, extra)
    expect(row.entered).toBe(true)
    expect(row.grade).toMatchObject({ total: 25, letter: 'NG', failed: { label: 'Theory' } })
    expect(row.typo).toEqual({ value: 7, last: 48, tenfold: 70 })
    expect(ledgerRow(kid, { components: { theory: '7', practical: '18' } }, parts, 100, { ...extra, kept: true }).typo).toBeNull()
    const bad = ledgerRow(kid, { components: { theory: '80', practical: '12.3' } }, parts, 100, extra)
    expect(bad.cells.map((c) => c.bad)).toEqual(['over', 'half'])
    expect(bad.grade).toBeNull()
  })

  it('an exempt student has no cells and counts as entered', () => {
    const row = ledgerRow(kid, { notTaking: true }, parts, 100, extra)
    expect(row).toMatchObject({ exempt: true, cells: [], entered: true, grade: null })
  })

  it('downloads as a CSV with names, numbers and a column per part', () => {
    const rows = [ledgerRow(kid, { components: { theory: '60', practical: '20' } }, parts, 100, extra), ledgerRow({ ...kid, enrollmentId: 'e2', studentName: 'Rai, "Bibek"' }, undefined, parts, 100, { ...extra, number: undefined })]
    expect(markSheetFile(rows, parts, { student: 'Student', number: 'Student number' })).toBe(
      '\uFEFFStudent,Student number,Theory /75,Practical /25\r\nManish Rai,SMS-2080-0125,60,20\r\n"Rai, ""Bibek""",,,\r\n',
    )
  })
})
