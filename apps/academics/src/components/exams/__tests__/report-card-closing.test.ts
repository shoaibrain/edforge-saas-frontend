/** A printed report card never leaves the signature lines alone, and reads in Nepali for a Nepali reader. */

import { describe, it, expect } from 'vitest'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import ne from '@edforge/i18n/locales/ne/academics.json'
import { buildReportCardHtml, reportCardPrintOptions } from '../ReportCardPrint'

const exam = { examName: 'Final Term', examType: 'final' } as unknown as ExamResponseDto
const card = {
  cardId: 'card-1',
  studentId: 's1',
  studentIdentity: { legalName: 'Maya Chen', gradeLevel: '10' },
  courseScores: [],
  totalScore: 0,
  totalMaxMarks: 0,
  termGpa: 0,
  overallGrade: 'A',
  status: 'published',
} as unknown as ResultCardResponseDto

describe('the printed report card', () => {
  const doc = new DOMParser().parseFromString(buildReportCardHtml(card, exam, 'Alder Ridge School'), 'text/html')

  it('moves the summary, remarks and signature lines to a new page together', () => {
    const closing = doc.querySelector('.closing')!
    for (const part of ['.summary', '.remarks', '.signs', '.footer']) expect(closing.querySelector(part)).not.toBeNull()
    expect(doc.querySelector('style')!.textContent).toContain('.closing { break-inside: avoid; }')
  })

  it('names the student beside the signature lines, for a page read on its own', () => {
    expect(doc.querySelector('.closing .footer')!.textContent).toContain('Maya Chen · Final Term')
  })

  it('has no English wording left for a Nepali reader', () => {
    const t = (key: string) =>
      key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], ne) as string
    const { labels, examTypeLabel } = reportCardPrintOptions(t, exam, { printedOn: '', lang: 'ne' })
    // Abbreviations schools print as they are, and the language tag.
    const asIs = new Set(['gpa', 'absent', 'emisPrefix', 'lang'])
    const english = Object.entries({ ...labels, examTypeLabel }).filter(
      ([key, value]) => !asIs.has(key) && !/[\u0900-\u097F]/.test(value ?? ''),
    )
    expect(english).toEqual([])
  })
})
