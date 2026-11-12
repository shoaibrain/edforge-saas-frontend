/**
 * openReportCardPrint writes the card into a new window and prints it. A
 * `noopener` window always comes back null, which used to make it a no-op.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { openReportCardPrint } from '../ReportCardPrint'

const exam = { examName: 'Final Term', examType: 'final' } as unknown as ExamResponseDto
const card = {
  cardId: 'card-1',
  studentId: 's1',
  studentIdentity: { legalName: 'Elisha Limbu' },
  courseScores: [
    { courseId: 'c1', examCourseId: 'ec1', courseName: 'English', rawScore: 78, maxMarks: 100, grade: 'B+', gpa: 3.2, isPassing: true },
  ],
  totalScore: 78,
  totalMaxMarks: 100,
  termGpa: 3.2,
  overallGrade: 'B+',
  status: 'published',
} as unknown as ResultCardResponseDto

function fakeWindow() {
  const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn(), readyState: 'complete' }
  return { document: doc, opener: {} as unknown, focus: vi.fn(), print: vi.fn(), onload: null as unknown }
}

afterEach(() => vi.restoreAllMocks())

describe('openReportCardPrint', () => {
  it('opens a window it can write to, cuts it loose, writes the card and prints it', () => {
    const win = fakeWindow()
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    expect(openReportCardPrint(card, exam, 'Sunshine Private')).toBe(true)

    expect(open.mock.calls[0][2]).not.toContain('noopener')
    expect(win.opener).toBeNull()
    expect(win.document.write).toHaveBeenCalledWith(expect.stringContaining('Elisha Limbu'))
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('waits for the page to load before printing when it is not ready yet', () => {
    const win = fakeWindow()
    win.document.readyState = 'loading'
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    openReportCardPrint(card, exam)
    expect(win.print).not.toHaveBeenCalled()
    ;(win.onload as () => void)()
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('says so when the popup is blocked', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openReportCardPrint(card, exam)).toBe(false)
  })
})
