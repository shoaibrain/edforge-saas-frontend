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
  const button = { addEventListener: vi.fn() }
  const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn(), readyState: 'complete', querySelector: vi.fn(() => button) }
  return { document: doc, button, opener: {} as unknown, focus: vi.fn(), print: vi.fn(), onload: null as unknown }
}

afterEach(() => vi.restoreAllMocks())

describe('openReportCardPrint', () => {
  it('heads the card with the school’s letterhead, and escapes it', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    openReportCardPrint(card, exam, 'Alder Ridge', {
      letterhead: { name: 'Alder Ridge School', addressLines: ['14 Ridge Road', '<Millbrook>'], contact: '+1 970 555 0145', logoUrl: 'https://bucket.s3.amazonaws.com/logo.png?a=1&b=2' },
    })

    const html = win.document.write.mock.calls[0][0] as string
    expect(html).toContain('<img class="logo" src="https://bucket.s3.amazonaws.com/logo.png?a=1&amp;b=2"')
    expect(html).toContain('<div class="school">Alder Ridge School</div>')
    expect(html).toContain('<div class="where">14 Ridge Road</div>')
    expect(html).toContain('&lt;Millbrook&gt;')
    expect(html).toContain('+1 970 555 0145')
  })

  it('opens a window it can write to, cuts it loose, writes the card and prints it', () => {
    const win = fakeWindow()
    const open = vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)

    expect(openReportCardPrint(card, exam, 'Sunshine Private')).toBe(true)

    expect(open.mock.calls[0][2]).not.toContain('noopener')
    expect(win.opener).toBeNull()
    expect(win.document.write).toHaveBeenCalledWith(expect.stringContaining('Elisha Limbu'))
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('names a subject by its course, not by its subject area', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    const nepali = { ...card.courseScores[0], courseName: 'Nepali', academicSubject: 'World Languages', subjectArea: 'world_languages' }

    openReportCardPrint({ ...card, courseScores: [nepali] } as unknown as ResultCardResponseDto, exam)

    const written = win.document.write.mock.calls[0][0] as string
    expect(written).toContain('Nepali')
    expect(written).not.toContain('World Languages')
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

  it('writes no inline script, so it can run under a script-src self policy', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    openReportCardPrint(card, exam)
    const html = win.document.write.mock.calls[0][0] as string
    expect(html).not.toMatch(/<script/i)
    expect(html).not.toMatch(/\son[a-z]+\s*=/i)
  })

  it('wires the print button from this page', () => {
    const win = fakeWindow()
    vi.spyOn(window, 'open').mockReturnValue(win as unknown as Window)
    openReportCardPrint(card, exam)
    expect(win.document.querySelector).toHaveBeenCalledWith('[data-print]')
    const [event, handler] = win.button.addEventListener.mock.calls[0] as [string, () => void]
    expect(event).toBe('click')
    win.print.mockClear()
    handler()
    expect(win.print).toHaveBeenCalledTimes(1)
  })

  it('says so when the popup is blocked', () => {
    vi.spyOn(window, 'open').mockReturnValue(null)
    expect(openReportCardPrint(card, exam)).toBe(false)
  })
})
