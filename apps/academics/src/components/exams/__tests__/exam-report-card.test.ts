/**
 * Unit tests for the scheme-aware printable report card (buildReportCardHtml).
 *
 * These cover the division-vs-letter_gpa print branching as pure functions.
 */

import { describe, it, expect } from 'vitest'
import type { ExamResponseDto, ResultCardResponseDto } from '@aibrains/shared-types'
import { buildReportCardHtml } from '../ReportCardPrint'

// ---- buildReportCardHtml fixtures -------------------------------------------

const exam = { examName: 'Final Term', examType: 'final' } as unknown as ExamResponseDto

function divisionCard(overrides: Partial<ResultCardResponseDto> = {}): ResultCardResponseDto {
  return {
    courseId: 'x',
    cardId: 'card-1',
    studentId: 's1',
    studentIdentity: { legalName: 'Shruti Jha', gradeLevel: '10', emisStudentId: '111' },
    courseScores: [
      {
        courseId: 'c1',
        examCourseId: 'ec1',
        courseName: 'English',
        rawScore: 120,
        maxMarks: 150,
        passMarks: 60,
        pass: true,
        grade: 'A',
        gpa: 3.6,
        isPassing: true,
        components: [
          { code: 'theory', label: 'Theory', fullMarks: 100, passMarks: 40, obtained: 80, pass: true },
          { code: 'practical', label: 'Practical', fullMarks: 50, passMarks: 20, obtained: 40, pass: true },
        ],
      },
      {
        courseId: 'c2',
        examCourseId: 'ec2',
        courseName: 'Mathematics',
        rawScore: 0,
        maxMarks: 100,
        passMarks: 40,
        pass: false,
        notGraded: true,
        grade: 'NG',
        gpa: 0,
        isPassing: false,
      },
    ],
    totalScore: 120,
    totalMaxMarks: 250,
    termGpa: 0,
    overallGrade: 'NG',
    percentage: 78,
    division: 'First Division',
    result: 'pass',
    classRank: null,
    status: 'draft',
    ...overrides,
  } as unknown as ResultCardResponseDto
}

function letterCard(): ResultCardResponseDto {
  return {
    cardId: 'card-2',
    studentId: 's2',
    studentIdentity: { legalName: 'Yash Mandal' },
    courseScores: [
      { courseId: 'c1', examCourseId: 'ec1', courseName: 'English', rawScore: 78, maxMarks: 100, grade: 'B+', gpa: 3.2, isPassing: true },
    ],
    totalScore: 78,
    totalMaxMarks: 100,
    termGpa: 3.2,
    overallGrade: 'B+',
    status: 'published',
  } as unknown as ResultCardResponseDto
}

describe('buildReportCardHtml', () => {
  it('renders the division scheme (band, PASS, %, components, AB)', () => {
    const html = buildReportCardHtml(divisionCard(), exam, 'Sunshine Private')
    expect(html).toContain('Sunshine Private')
    expect(html).toContain('Shruti Jha')
    expect(html).toContain('First Division')
    expect(html).toContain('PASS')
    expect(html).toContain('78.0%')
    expect(html).toContain('Theory 80/100')
    expect(html).toContain('AB') // the notGraded Mathematics row
  })

  it('renders the letter_gpa scheme (GPA/Overall, no Division)', () => {
    const html = buildReportCardHtml(letterCard(), exam)
    expect(html).toContain('Term GPA')
    expect(html).toContain('Overall')
    expect(html).toContain('B+')
    expect(html).not.toContain('Division')
  })

  it('uses localized print labels when provided', () => {
    const html = buildReportCardHtml(letterCard(), exam, undefined, {
      printedOn: '२०८३ असार १६',
      examTypeLabel: 'अन्तिम',
      labels: {
        reportCard: 'रिपोर्ट कार्ड',
        progressReport: 'प्रगति रिपोर्ट',
        printSavePdf: 'प्रिन्ट / PDF रूपमा सेभ',
        printed: 'प्रिन्ट गरिएको',
        generatedBy: 'EdForge द्वारा सिर्जना गरिएको',
        lang: 'ne-NP',
      },
    })
    expect(html).toContain('<html lang="ne-NP">')
    expect(html).toContain('रिपोर्ट कार्ड')
    expect(html).toContain('प्रगति रिपोर्ट')
    expect(html).toContain('Final Term &middot; अन्तिम')
    expect(html).toContain('प्रिन्ट गरिएको २०८३ असार १६')
    expect(html).toContain('EdForge द्वारा सिर्जना गरिएको')
  })

  it('HTML-escapes dynamic text (no injection)', () => {
    const html = buildReportCardHtml(
      divisionCard({
        studentIdentity: { legalName: '<script>alert(1)</script>' },
      } as Partial<ResultCardResponseDto>),
      exam,
    )
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script>alert(1)')
  })
})
