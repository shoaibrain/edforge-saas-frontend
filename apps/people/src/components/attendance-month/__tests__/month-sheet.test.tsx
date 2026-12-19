/** The month table's sheet (P12): sound by the table kit's own rules, and without the letters or ticks. */
import { describe, expect, it } from 'vitest'
import { sheetProblems } from '@edforge/ui'
import { monthSheet } from '../month-sheet'

const sheet = monthSheet({ t: (k) => k, archetype: 'PABSON', monthName: 'Mangsir', departments: [{ value: 'd', label: 'Arts' }], months: [{ value: '2026-10-17', label: 'Kartik 2083' }], currentMonth: 'Mangsir 2083', jobOf: () => 'Teacher', wordsOf: () => '21 in' })

describe('the staff attendance month sheet', () => {
  it('has nothing the table kit refuses', () => {
    expect(sheetProblems(sheet)).toEqual([])
  })

  it('is the lead and the plan’s four columns, presets by status only, no ticks and no inline action', () => {
    expect(sheet.columns.map((c) => c.id)).toEqual(['month', 'late', 'absent', 'leave', 'in'])
    expect(sheet.columns[0]?.label).toBe('Mangsir')
    expect(sheet.presets?.choices.map((c) => c.value)).toEqual(['late', 'absent'])
    expect(sheet.bulk).toBeUndefined()
    expect(sheet.action).toBeUndefined()
    expect(sheet.filters).toBeUndefined()
  })
})
