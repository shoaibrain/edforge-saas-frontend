/** WhoField: Enter adds the highlighted child or family, and nothing when nothing matches. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { FamilyResponse } from '@edforge/types'
import { WhoField } from '../WhoField'

vi.mock('@edforge/finance-services', () => ({
  useSearchStudents: (_s: string, q: string) => ({
    data: q ? [
      { studentId: 'a', fullName: 'Aadesh Chaudhary', currentGradeLevel: '3', studentNumber: 'N-8' },
      { studentId: 'b', fullName: 'Aashik Chaudhary', currentGradeLevel: '2', studentNumber: 'N-65' },
    ] : [],
    isFetching: false,
  }),
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))
afterEach(cleanup)

const families = [{ id: 'f1', name: 'Chaudhary family', primaryContact: { name: 'Santosh' } }] as unknown as FamilyResponse[]

function setup() {
  const onChange = vi.fn()
  render(<WhoField schoolId="s" tokens={[]} onChange={onChange} families={families} grades={[]} gradeLabel={(g) => `Grade ${g}`} quick={[]} />)
  return { onChange, box: screen.getByRole('combobox') }
}

describe('WhoField Enter', () => {
  it('adds the first match, the family before its children', () => {
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'chaudhary' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith([{ kind: 'family', familyId: 'f1', name: 'Chaudhary family' }])
  })

  it('adds the one child the words match', () => {
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'aashik' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith([{ kind: 'student', studentId: 'b', name: 'Aashik Chaudhary', grade: '2', studentNumber: 'N-65' }])
  })

  it('does nothing on Enter with no match', () => {
    const { onChange, box } = setup()
    fireEvent.change(box, { target: { value: 'zz' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onChange).not.toHaveBeenCalled()
  })
})
