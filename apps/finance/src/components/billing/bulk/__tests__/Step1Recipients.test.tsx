/**
 * Step 1 at the size of the pilot school: 607 active students, sorted by
 * surname, of which Grade 9 has 44. These are the numbers the old 500-row
 * roster could not show — the last surnames were missing and Grade 9 read 34.
 */
import { describe, it, expect, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import type { StudentSearchResult } from '@edforge/finance-services'
import { Step1Recipients } from '../Step1Recipients'
import { emptySelection, type SelectionState } from '../types'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k}:${o.count}` : k),
  }),
}))

function S(i: number, grade: string, fullName: string): StudentSearchResult {
  return {
    studentId: `s-${i}`,
    firstName: fullName.split(' ')[0],
    lastName: fullName.split(' ').at(-1) ?? '',
    fullName,
    studentNumber: `SN-${i}`,
    currentGradeLevel: grade,
    status: 'active',
  }
}

const roster: StudentSearchResult[] = [
  ...Array.from({ length: 43 }, (_, i) => S(i, '9', `Grade Nine ${String(i).padStart(2, '0')}`)),
  ...Array.from({ length: 563 }, (_, i) => S(43 + i, '5', `Grade Five ${String(i).padStart(3, '0')}`)),
  S(606, '9', 'ABISHEK KUMAR THAKUR'),
]

function Harness({ students }: { students: StudentSearchResult[] }) {
  const [selection, setSelection] = useState<SelectionState>(emptySelection)
  return <Step1Recipients students={students} selection={selection} setSelection={setSelection} />
}

describe('Step1Recipients with the whole roster', () => {
  it('counts every student, not a page of them', () => {
    render(<Harness students={roster} />)

    expect(screen.getByText('bulkGenerate.step1.studentTotalCount:607')).toBeInTheDocument()
    expect(screen.getByText('/ 607')).toBeInTheDocument()
    expect(screen.getByText('bulkGenerate.common.studentCount:44')).toBeInTheDocument()
  })

  it('finds the alphabetically last student by full name and selects them', () => {
    render(<Harness students={roster} />)

    fireEvent.change(screen.getByPlaceholderText('bulkGenerate.step1.searchPlaceholder'), {
      target: { value: 'abishek kumar' },
    })
    expect(screen.getByText('bulkGenerate.step1.studentMatchCount:1')).toBeInTheDocument()

    fireEvent.click(screen.getByText('ABISHEK KUMAR THAKUR'))
    expect(screen.getByText('/ 607').parentElement).toHaveTextContent(/^1 \/ 607$/)
  })

  it('selects all 607 with Select all', () => {
    render(<Harness students={roster} />)

    fireEvent.click(screen.getByText('bulkGenerate.step1.selectAll'))

    expect(screen.getByText('/ 607').parentElement).toHaveTextContent(/^607 \/ 607$/)
  })
})
