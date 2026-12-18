/**
 * WhoField: Enter adds the highlighted child or family, and nothing when
 * nothing matches. The student search waits for typing to pause (S13-14);
 * families are read by name prefix only once two characters are typed.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import type { FamilyResponse } from '@edforge/types'
import { WhoField, WHO_SEARCH_DEBOUNCE_MS } from '../WhoField'

const searched = vi.hoisted(() => [] as string[])
const familyReads = vi.hoisted(() => [] as [string, string][])
vi.mock('@edforge/finance-services', () => ({
  useFamilySearch: (schoolId: string, prefix: string) => {
    familyReads.push([schoolId, prefix])
    const asked = !!schoolId && prefix.length >= 2
    return { data: asked && 'chaudhary family'.startsWith(prefix) ? families : undefined, isFetching: false }
  },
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
  familyReads.length = 0
})

const families = vi.hoisted(() => [{ id: 'f1', name: 'Chaudhary family', primaryContact: { name: 'Santosh' } }]) as unknown as FamilyResponse[]

function setup({ familySearch = true }: { familySearch?: boolean } = {}) {
  const onChange = vi.fn()
  render(<WhoField schoolId="s" tokens={[]} onChange={onChange} familySearch={familySearch} grades={[]} gradeLabel={(g) => `Grade ${g}`} quick={[]} />)
  return { onChange, box: screen.getByRole('combobox') }
}

describe('WhoField Enter', () => {
  it('adds the first match, the family before its children', () => {
    vi.useFakeTimers()
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'chaudhary' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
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

  it("keeps the server's match on a guardian's phone, which the name doesn't hold", () => {
    vi.useFakeTimers()
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: '9841234567' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(searched).toContain('9841234567')
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('Aadesh Chaudhary'), expect.stringContaining('Aashik Chaudhary')])
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith([{ kind: 'student', studentId: 'a', name: 'Aadesh Chaudhary', grade: '3', studentNumber: 'N-8' }])
  })

  it('narrows a phone match by the name typed after it', () => {
    vi.useFakeTimers()
    const { box } = setup()
    fireEvent.change(box, { target: { value: '9841234567 aashik' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('Aashik Chaudhary')])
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

  it('reads no families until two characters are typed, and none without familySearch', () => {
    vi.useFakeTimers()
    const { box } = setup()
    fireEvent.change(box, { target: { value: 'c' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(familyReads.filter(([s, q]) => s && q.length >= 2)).toEqual([])
    fireEvent.change(box, { target: { value: 'ch' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(familyReads.filter(([s, q]) => s && q.length >= 2).at(-1)).toEqual(['s', 'ch'])
    cleanup()
    familyReads.length = 0
    const other = setup({ familySearch: false })
    fireEvent.change(other.box, { target: { value: 'chaudhary' } })
    act(() => void vi.advanceTimersByTime(WHO_SEARCH_DEBOUNCE_MS))
    expect(familyReads.every(([s]) => s === '')).toBe(true)
  })
})
