import { describe, it, expect, vi } from 'vitest'
import {
  buildSectionCandidates,
  enrollSequentially,
  fetchAllPages,
  filterSectionCandidates,
  getSpotsRemaining,
  isRosterableEnrollment,
} from './section-candidates'

const TODAY = '2026-11-15'

function enrollment(studentId: string, gradeLevel: string, extra: Record<string, unknown> = {}): any {
  return { studentId, gradeLevel, status: 'enrolled', ...extra }
}

function student(studentId: string, firstName: string, lastName: string, studentNumber?: string): any {
  return { studentId, firstName, lastName, studentNumber }
}

describe('fetchAllPages', () => {
  it('follows the cursor through empty filtered pages until hasMore is false', async () => {
    const pages = [
      { items: [1], hasMore: true, lastEvaluatedKey: 'a' },
      { items: [], hasMore: true, lastEvaluatedKey: 'b' },
      { items: [2, 3], hasMore: false },
    ]
    const fetchPage = vi.fn(async (_cursor: string | undefined) => pages.shift()!)
    const result = await fetchAllPages(fetchPage)
    expect(result).toEqual({ items: [1, 2, 3], truncated: false })
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([undefined, 'a', 'b'])
  })

  it('stops at the page cap and reports truncation', async () => {
    const fetchPage = vi.fn(async () => ({ items: [0], hasMore: true, lastEvaluatedKey: 'k' }))
    const result = await fetchAllPages(fetchPage, 3)
    expect(result).toEqual({ items: [0, 0, 0], truncated: true })
  })
})

describe('isRosterableEnrollment', () => {
  it('mirrors the backend enroll gate', () => {
    expect(isRosterableEnrollment(enrollment('s', '4'), TODAY)).toBe(true)
    expect(isRosterableEnrollment(enrollment('s', '4', { status: 'pending' }), TODAY)).toBe(true)
    expect(isRosterableEnrollment(enrollment('s', '4', { status: 'withdrawn' }), TODAY)).toBe(false)
    expect(isRosterableEnrollment(enrollment('s', '4', { exitWithdrawDate: '2026-11-14' }), TODAY)).toBe(false)
    expect(isRosterableEnrollment(enrollment('s', '4', { exitWithdrawDate: TODAY }), TODAY)).toBe(true)
  })
})

describe('buildSectionCandidates', () => {
  const enrollments = [
    enrollment('s1', '4'),
    enrollment('s2', '4'),
    enrollment('s3', '4'),
    enrollment('s4', '5'),
    enrollment('s5', '4', { status: 'withdrawn' }),
    enrollment('s6', '4', { studentName: 'Legacy Name' }),
  ]
  const students = [
    student('s1', 'Bindu', 'Adhikari', 'N-1'),
    student('s2', 'Aahil', 'Ansari', 'N-2'),
    student('s3', 'Priya', 'Thapa', 'N-3'),
    student('s4', 'Kiran', 'Rai', 'N-4'),
  ]

  const candidates = buildSectionCandidates({
    enrollments,
    students,
    rosterStudentIds: new Set(['s3']),
    siblingSectionByStudent: new Map([['s2', 'SOC04A']]),
    today: TODAY,
  })

  it('excludes the current roster and non-rosterable enrollments', () => {
    expect(candidates.map((c) => c.studentId).sort()).toEqual(['s1', 's2', 's4', 's6'])
  })

  it('joins display fields, falls back to the enrollment name, and sorts by last name', () => {
    expect(candidates.map((c) => c.displayName)).toEqual([
      'Bindu Adhikari',
      'Aahil Ansari',
      'Legacy Name',
      'Kiran Rai',
    ])
    expect(candidates[0]).toMatchObject({ studentNumber: 'N-1', gradeLevel: '4' })
  })

  it('tags students rostered in a sibling section', () => {
    expect(candidates.find((c) => c.studentId === 's2')?.otherSection).toBe('SOC04A')
    expect(candidates.find((c) => c.studentId === 's1')?.otherSection).toBeUndefined()
  })

  it('filters by grade set and by name or student number', () => {
    expect(filterSectionCandidates(candidates, new Set(['5']), '').map((c) => c.studentId)).toEqual(['s4'])
    expect(filterSectionCandidates(candidates, null, 'ansari').map((c) => c.studentId)).toEqual(['s2'])
    expect(filterSectionCandidates(candidates, new Set(['4']), 'n-1').map((c) => c.studentId)).toEqual(['s1'])
  })
})

describe('getSpotsRemaining', () => {
  it('uses the larger of the section counter and the roster count', () => {
    expect(getSpotsRemaining(30, 1, 1)).toBe(29)
    expect(getSpotsRemaining(30, 5, 3)).toBe(25)
    expect(getSpotsRemaining(30, 3, 5)).toBe(25)
    expect(getSpotsRemaining(30, 31, undefined)).toBe(0)
  })
})

describe('enrollSequentially', () => {
  const parse = (e: unknown) => e as { statusCode?: number; message: string }

  it('enrolls one at a time, continues past failures, and treats 409 as enrolled', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const enroll = vi.fn(async (id: string) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await Promise.resolve()
      inFlight--
      if (id === 'b') throw { statusCode: 400, message: 'no active enrollment' }
      if (id === 'c') throw { statusCode: 409, message: 'already enrolled' }
    })
    const progress = vi.fn()
    const outcomes = await enrollSequentially(['a', 'b', 'c', 'd'], enroll, parse, progress)

    expect(maxInFlight).toBe(1)
    expect(outcomes).toEqual([
      { studentId: 'a', status: 'enrolled' },
      { studentId: 'b', status: 'failed', message: 'no active enrollment' },
      { studentId: 'c', status: 'enrolled' },
      { studentId: 'd', status: 'enrolled' },
    ])
    expect(progress).toHaveBeenLastCalledWith(4, 4)
  })

  it('stops on a capacity error and marks the rest not attempted', async () => {
    const enroll = vi.fn(async (id: string) => {
      if (id === 'b') throw { statusCode: 400, message: 'Section x is at capacity (30/30)' }
    })
    const outcomes = await enrollSequentially(['a', 'b', 'c'], enroll, parse)
    expect(enroll).toHaveBeenCalledTimes(2)
    expect(outcomes.map((o) => o.status)).toEqual(['enrolled', 'failed', 'not_attempted'])
  })
})
