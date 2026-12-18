import { describe, it, expect } from 'vitest'
import { gradeSpan } from '../fees-view'

const GRADES = ['PK', 'K', '1', '2', '11', '12']

describe('gradeSpan', () => {
  it('reads a run as a range and every grade as all', () => {
    const label = (g: string) => (/^\d+$/.test(g) ? `Grade ${g}` : g)
    expect(gradeSpan({ gradeLevels: ['1', '2'] }, GRADES, label, 'All grades')).toBe('Grade 1 – Grade 2')
    expect(gradeSpan({ gradeLevels: [] }, GRADES, label, 'All grades')).toBe('All grades')
    expect(gradeSpan({ gradeLevels: ['PK', '11'] }, GRADES, label, 'All grades')).toBe('PK, Grade 11')
  })
})
