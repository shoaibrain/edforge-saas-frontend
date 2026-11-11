import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}))

vi.mock('@edforge/archetype', () => ({
  UuidBadge: ({ value }: { value: string }) => <span>{value}</span>,
}))

vi.mock('@edforge/finance-services', () => ({
  useSearchStudents: (_schoolId: string, search: string) => ({
    data:
      search.length >= 2
        ? [
            {
              studentId: 's-9',
              firstName: 'ABISHEK KUMAR',
              lastName: 'THAKUR',
              fullName: 'ABISHEK KUMAR THAKUR',
              studentNumber: '0912',
              currentGradeLevel: '9',
              status: 'active',
            },
          ]
        : [],
    isLoading: false,
  }),
}))

import { StudentSearchInput } from '../StudentSearchInput'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('StudentSearchInput', () => {
  it("hands back the chosen student's grade and number with their id and name", () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    render(<StudentSearchInput schoolId="sch-1" value={null} onChange={onChange} />)

    fireEvent.change(screen.getByPlaceholderText('studentSearch.placeholder'), {
      target: { value: 'abishek' },
    })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    fireEvent.click(screen.getByText('ABISHEK KUMAR THAKUR'))

    expect(onChange).toHaveBeenCalledWith({
      studentId: 's-9',
      studentName: 'ABISHEK KUMAR THAKUR',
      currentGradeLevel: '9',
      studentNumber: '0912',
    })
  })

  it('reports a cleared selection as null', () => {
    const onChange = vi.fn()
    render(
      <StudentSearchInput
        schoolId="sch-1"
        value={{ studentId: 's-9', studentName: 'ABISHEK KUMAR THAKUR', currentGradeLevel: '9' }}
        onChange={onChange}
      />,
    )

    fireEvent.click(screen.getByRole('button'))

    expect(onChange).toHaveBeenCalledWith(null)
  })
})
