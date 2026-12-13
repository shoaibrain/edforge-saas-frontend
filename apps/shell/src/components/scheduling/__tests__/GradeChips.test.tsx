import { useState } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initI18n } from '@edforge/i18n'

const reads = vi.hoisted(() => ({ result: {} as Record<string, unknown> }))
vi.mock('@edforge/api-client/school-reads', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useSchoolEnabledGradeOptions: () => reads.result,
}))

import { GradeChips, type GradeChip } from '../GradeChips'
import { useSchoolGradeChips } from '../useSchoolGradeChips'

const GRADES: GradeChip[] = [
  { code: 'PG', label: 'Playgroup' },
  { code: 'NUR', label: 'Nursery' },
  { code: '1', label: 'Class 1', note: 'from Day shift' },
  { code: '2', label: 'Class 2', disabledReason: 'In the morning shift' },
]

function Harness({ initial = [] as string[], spy = vi.fn() }) {
  const [value, setValue] = useState<string[]>(initial)
  return (
    <GradeChips
      grades={GRADES}
      value={value}
      onChange={(next) => {
        spy(next)
        setValue(next)
      }}
    />
  )
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})

describe('GradeChips', () => {
  it('selects and deselects, in the school’s grade order', () => {
    const spy = vi.fn()
    render(<Harness initial={['1']} spy={spy} />)
    expect(screen.getByRole('group', { name: 'Grades' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Playgroup' }))
    expect(spy).toHaveBeenLastCalledWith(['PG', '1'])
    expect(screen.getByRole('button', { name: 'Playgroup' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /Class 1/ }))
    expect(spy).toHaveBeenLastCalledWith(['PG'])
    expect(screen.getByRole('button', { name: /Class 1/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('never sends a code the school does not offer', () => {
    const spy = vi.fn()
    render(<Harness initial={['11', 'NUR']} spy={spy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Playgroup' }))
    expect(spy).toHaveBeenLastCalledWith(['PG', 'NUR'])
  })

  it('works from the keyboard', async () => {
    const user = userEvent.setup()
    const spy = vi.fn()
    render(<Harness spy={spy} />)

    await user.tab()
    expect(screen.getByRole('button', { name: 'Playgroup' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    await user.keyboard(' ')
    expect(spy).toHaveBeenLastCalledWith(['PG', 'NUR'])
  })

  it('shows a note, and a disabled reason that blocks the choice', () => {
    const spy = vi.fn()
    render(<Harness spy={spy} />)
    expect(screen.getByRole('button', { name: 'Class 1 from Day shift' })).toBeInTheDocument()

    const blocked = screen.getByRole('button', { name: 'Class 2 In the morning shift' })
    expect(blocked).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(blocked)
    expect(spy).not.toHaveBeenCalled()
  })

  it('gives every chip a 44px touch target', () => {
    render(<Harness />)
    for (const chip of screen.getAllByRole('button')) expect(chip.className).toContain('h-11')
  })

  it('says so when the school has no grades', () => {
    render(<GradeChips grades={[]} value={[]} onChange={vi.fn()} />)
    expect(screen.getByText('This school has no grades yet. Choose them in Grades first.')).toBeInTheDocument()
  })
})

describe('useSchoolGradeChips', () => {
  beforeEach(() => {
    reads.result = {}
  })

  it('offers only enabledGradeLevels, with the school’s own names as saved', () => {
    reads.result = {
      options: [
        { value: 'NUR', label: 'Nursery' },
        { value: '1', label: 'Grade 1' },
      ],
      isLoading: false,
      source: 'enabledGradeLevels',
      labels: { NUR: { en: 'Little Stars' } },
    }
    const { result } = renderHook(() => useSchoolGradeChips('s1'))
    expect(result.current.grades.map((g) => g.code)).toEqual(['NUR', '1'])
    expect(result.current.grades[0].label).toBe('Little Stars')
  })

  it('offers nothing when the grades only come from a range or the catalog', () => {
    reads.result = { options: [{ value: '1', label: 'Grade 1' }], isLoading: false, source: 'gradeRange', labels: {} }
    expect(renderHook(() => useSchoolGradeChips('s1')).result.current.grades).toEqual([])
    reads.result = { ...reads.result, source: 'fallback' }
    expect(renderHook(() => useSchoolGradeChips('s1')).result.current.grades).toEqual([])
  })
})
