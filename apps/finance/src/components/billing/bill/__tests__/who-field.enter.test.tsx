/**
 * WhoField: Enter adds the highlighted child or family, and nothing when
 * nothing matches. The student search waits for typing to pause (S13-14).
 * The school's families are read the first time the field is used, not on open.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import type { FamilyResponse } from '@edforge/types'
import { WhoField, WHO_SEARCH_DEBOUNCE_MS } from '../WhoField'

const searched = vi.hoisted(() => [] as string[])
const loaded = vi.hoisted(() => [] as string[])
vi.mock('@edforge/finance-services', () => ({
  useLoadSchoolFamilies: () => (schoolId: string) => void loaded.push(schoolId),
  useSchoolFamilies: () => ({ data: [] }),
  useSearchStudents: (_s: string, q: string) => {
    searched.push(q)
    return {
    data: q ? [
      { studentId: 'a', fullName: 'Aadesh Chaudhary', currentGradeLevel: '3', studentNumber: 'N-8' },
      { studentId: 'b', fullName: 'Aashik Chaudhary', currentGradeLevel: '2', studentNumber: 'N-65' },
    ] : [],
    isFetching: false,
    }
  },
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  searched.length = 0
  loaded.length = 0
})

const families = [{ id: 'f1', name: 'Chaudhary family', primaryContact: { name: 'Santosh' } }] as unknown as FamilyResponse[]

function setup() {
  const onChange = vi.fn()
  render(<WhoField schoolId="s" tokens={[]} onChange={onChange} families={families} grades={[]} gradeLabel={(g) => `Grade ${g}`} quick={[]} />)
  return { onChange, box: screen.getByRole('combobox') }
}

describe('WhoField families', () => {
  it('reads the families once, the first time the field is used', () => {
    const { box } = setup()
    expect(loaded).toEqual([])
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'ch' } })
    fireEvent.blur(box)
    fireEvent.focus(box)
    expect(loaded).toEqual(['s'])
  })
})

describe('WhoField closing', () => {
  it('leaves no timer behind when the field goes away before the list closes', () => {
    vi.useFakeTimers()
    const { box } = setup()
    fireEvent.focus(box)
    const before = vi.getTimerCount()
    fireEvent.blur(box)
    expect(vi.getTimerCount()).toBe(before + 1)
    cleanup()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the list open when the field is focused again before it closes', () => {
    vi.useFakeTimers()
    const { box } = setup()
    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'chaudhary' } })
    fireEvent.blur(box)
    fireEvent.focus(box)
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByRole('listbox')).toBeInTheDocument()
  })
})

describe('WhoField Enter', () => {
  it('adds the first match, the family before its children', () => {
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'chaudhary' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith([{ kind: 'family', familyId: 'f1', name: 'Chaudhary family' }])
  })

  it('adds the one child the words match', () => {
    vi.useFakeTimers()
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'aashik' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith([{ kind: 'student', studentId: 'b', name: 'Aashik Chaudhary', grade: '2', studentNumber: 'N-65' }])
  })

  it('does nothing on Enter with no match', () => {
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'zz' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('asks the server once typing pauses for 300 ms, not on every key', () => {
    vi.useFakeTimers()
    const { box } = setup()
    for (const value of ['aa', 'aas', 'aash', 'aashi']) {
      fireEvent.change(box, { target: { value } })
      act(() => void vi.advanceTimersByTime(100))
    }
    expect(searched.filter(Boolean)).toEqual([])
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS - 100))
    expect([...new Set(searched.filter(Boolean))]).toEqual(['aashi'])
    expect(WHO_SEARCH_DEBOUNCE_MS).toBe(300)
  })

  it('does not say "no match" while the search is still waiting', () => {
    vi.useFakeTimers()
    const { box } = setup()
    fireEvent.change(box, { target: { value: 'zz' } })
    expect(screen.queryByRole('status')).toBeNull()
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(screen.getByRole('status')).toHaveTextContent('bill.who.none')
  })
})
