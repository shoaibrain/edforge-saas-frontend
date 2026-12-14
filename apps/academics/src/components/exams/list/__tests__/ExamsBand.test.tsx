/**
 * The Exams band's to-do flag for "ready to publish" counts exams and names
 * the draft cards apart, never one word for both (S3-05, L-23).
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { initI18n } from '@edforge/i18n'
import { buildExamsView } from '../../../../lib/exams/list-view'
import { ExamsBand } from '../ExamsBand'

const exam = (examId: string, status: string, resultGenerationStatus?: string) =>
  ({ examId, examName: examId, examType: 'term', status, resultGenerationStatus, startDate: '2026-11-01', endDate: '2026-11-05', gradeLevels: ['9'] }) as never
const exams = [exam('mid', 'closed', 'generated'), exam('unit', 'closed', 'generated'), exam('done', 'closed', 'generated')]
const ctx = { calendar: 'gregorian', lang: 'en', today: '2026-12-06', gradeOrder: ['9'], gradeLabel: (g: string) => `Grade ${g}`, yearLabel: '2026' } as never

function band(draftCards: Map<string, { drafts: number; capped: boolean } | undefined>) {
  const view = buildExamsView({ exams, terms: [], draftsWithoutPapers: new Set(), draftCards, search: {}, today: '2026-12-06' })
  return render(
    <ExamsBand ctx={ctx} view={view} exams={exams} loading={false} onTerm={vi.fn()} onFlag={vi.fn()} onOpenMarks={vi.fn()} />,
  )
}

describe('ExamsBand ready to publish (S3-05, L-23)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('counts exams, and names the cards apart once every ready exam is counted', () => {
    band(new Map([['mid', { drafts: 31, capped: false }], ['unit', { drafts: 20, capped: false }], ['done', { drafts: 0, capped: false }]]))
    expect(screen.getByRole('button', { name: /exams ready to publish/ })).toHaveTextContent('2 exams ready to publish · 51 result cards')
  })

  it('names no card figure while one is still being counted, never 0', () => {
    band(new Map([['mid', { drafts: 31, capped: false }]]))
    const flag = screen.getByRole('button', { name: /exams ready to publish/ })
    expect(flag).toHaveTextContent('3 exams ready to publish')
    expect(flag).not.toHaveTextContent('card')
  })

  it('says a capped count with a plus', () => {
    band(new Map([['mid', { drafts: 500, capped: true }], ['unit', { drafts: 0, capped: false }], ['done', { drafts: 0, capped: false }]]))
    expect(screen.getByRole('button', { name: /exam ready to publish/ })).toHaveTextContent('1 exam ready to publish · 500+ result cards')
  })
})

describe('ExamsBand term count (HQ QA)', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('breaks the count down by every status, drafts and published included, so the parts add up to it', () => {
    const term = [exam('a', 'draft'), exam('b', 'draft'), exam('c', 'scheduled'), exam('d', 'in_progress'), exam('e', 'closed'), exam('f', 'published')]
    const view = buildExamsView({ exams: term, terms: [], draftsWithoutPapers: new Set(), draftCards: new Map(), search: {}, today: '2026-12-06' })
    render(<ExamsBand ctx={ctx} view={view} exams={term} loading={false} onTerm={vi.fn()} onFlag={vi.fn()} onOpenMarks={vi.fn()} />)
    expect(screen.getByText('2 drafts · 1 scheduled · 1 in progress · 1 closed · 1 published')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '2 drafts, 1 scheduled, 1 in progress, 1 closed, 1 published' })).toBeInTheDocument()
  })
})

describe('ExamsBand all-year count', () => {
  beforeAll(async () => {
    await initI18n().changeLanguage('en')
  })

  it('counts exams outside every term in the All year tile', () => {
    const terms = [{ id: 't1', name: 'Term 1', sequence: 1, startDate: '2026-04-14', endDate: '2026-07-31' }]
    const view = buildExamsView({ exams, terms, draftsWithoutPapers: new Set(), draftCards: new Map(), search: { term: 'all' }, today: '2026-12-06' })
    expect(view.unplaced).toBe(3)
    expect(view.strip[0]!.exams).toHaveLength(0)
    render(<ExamsBand ctx={ctx} view={view} exams={exams} loading={false} onTerm={vi.fn()} onFlag={vi.fn()} onOpenMarks={vi.fn()} />)
    expect(screen.getAllByText('3 exams').length).toBeGreaterThanOrEqual(2)
  })
})
