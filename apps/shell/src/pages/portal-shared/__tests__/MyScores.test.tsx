/** A student's scores: only what the server shares, and a failed read never passing as none. */
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MyScores } from '../MyScores'

const reads = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const terms = vi.hoisted(() => ({ current: { data: [{ id: 't1', name: 'Fall term' }] } as Record<string, unknown> }))
vi.mock('../../../hooks/usePortalScores', () => ({ usePortalScores: () => reads.current }))
vi.mock('../../../hooks/usePortalCurrentAcademicYear', () => ({ usePortalGradingPeriods: () => terms.current }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (key: string, o?: { score?: number; max?: number; term?: string }) => (o?.score !== undefined ? `${o.score} of ${o.max}` : o?.term ? `${o.term} report card` : key) }) }))

const ok = (items: unknown[]) => ({ data: { items }, isError: false, refetch: vi.fn() })
const show = () => render(<MyScores studentId="s" schoolId="c" academicYearId="y" onBack={vi.fn()} />)

describe('MyScores', () => {
  it('lists shared scores and published report cards as the server grades them', () => {
    reads.current = {
      sharing: true,
      shared: ok([{ sectionId: 'a', assignmentId: '1', name: 'Math quiz, ratios', earnedPoints: 18, possiblePoints: 20 }]),
      cards: ok([{ cardId: 'k', termId: 't1', courseScores: [{ examCourseId: 'e', courseName: 'History', grade: 'B−' }] }]),
    }
    show()
    expect(screen.getByText('18 of 20')).toBeInTheDocument()
    expect(screen.getByText('B−')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Fall term report card' })).toBeInTheDocument()
  })

  it('draws the card as a paper that opens full size, under the grade it names', async () => {
    reads.current = {
      sharing: false,
      shared: ok([]),
      cards: ok([{ cardId: 'k', termId: 't1', studentIdentity: { legalName: 'Ethan Carter', gradeLevel: '8' }, courseScores: [{ examCourseId: 'e', courseName: 'History', grade: 'B−' }] }]),
    }
    show()
    // On a computer the line under the title keeps the page head's space, 4 above and 20 below (kit .ph).
    expect(screen.getByText('Grade 8')).toHaveClass('mt-1', 'mb-5', 'text-sm', 'leading-5')
    screen.getByRole('button', { name: 'myScores.open' }).click()
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('says a failed read failed, not that there is nothing', () => {
    reads.current = { sharing: true, shared: { isError: true, refetch: vi.fn() }, cards: { isError: true, refetch: vi.fn() } }
    show()
    expect(screen.getByText('myScores.sharedError')).toBeInTheDocument()
    expect(screen.queryByText('myScores.sharedEmpty')).not.toBeInTheDocument()
    expect(screen.queryByText('myScores.cardsEmpty')).not.toBeInTheDocument()
  })

  it('says so when the school year or the term names could not be read', () => {
    reads.current = { sharing: true, shared: { isError: false, refetch: vi.fn() }, cards: ok([]) }
    terms.current = { isError: true, refetch: vi.fn() }
    render(<MyScores studentId="s" schoolId="c" retryYear={vi.fn()} onBack={vi.fn()} />)
    expect(screen.getByText('myScores.sharedError')).toBeInTheDocument()
    expect(screen.getByText('myScores.termsError')).toBeInTheDocument()
    terms.current = { data: [] }
  })

  it('leaves shared scores out while the school has not turned sharing on', () => {
    reads.current = { sharing: false, shared: ok([]), cards: ok([]) }
    show()
    expect(screen.queryByText('myScores.shared')).not.toBeInTheDocument()
    expect(screen.getByText('myScores.cardsEmpty')).toBeInTheDocument()
  })

  it('says nothing about report cards the school has not opened to the family', () => {
    reads.current = { sharing: false, shared: ok([]), cards: { data: null, isError: false, refetch: vi.fn() } }
    show()
    expect(screen.queryByText('myScores.cardsEmpty')).not.toBeInTheDocument()
    expect(screen.queryByText('myScores.cardsError')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
