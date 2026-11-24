/// <reference types="@testing-library/jest-dom" />
import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { ClassroomRow } from '../../../../lib/school/classrooms'
import type { InsightsBook } from '../../../../lib/school/insights'
import { Insights } from '../Insights'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params: _p, search: _s, ...rest }: { children: ReactNode; to: string; params?: unknown; search?: unknown }) => <a href={to} {...rest}>{children}</a>,
}))
const useStudentRates = vi.fn((..._args: unknown[]) => ({ rates: new Map([['z', 96], ['a', 92]]), isLoading: false }))
vi.mock('../useStudentRates', () => ({ useStudentRates: (...a: unknown[]) => useStudentRates(...a) }))

const policy = { minimumPassingGrade: 35, letterGrades: [{ letter: 'A', minPercentage: 80, maxPercentage: 100, gpaPoints: 4 }, { letter: 'E', minPercentage: 0, maxPercentage: 34.99, gpaPoints: 0 }] }
const grade = (studentId: string, pct: number, marks: Record<string, number>) => ({ studentId, numericGrade: pct, letterGrade: '', isFinal: false, updatedAt: '', assignments: Object.entries(marks).map(([id, earned]) => ({ assignmentId: id, assignmentName: id, possiblePoints: 10, earnedPoints: earned })) })
const books = new Map<string, InsightsBook>([['g5', { roster: [{ studentId: 'a', studentName: 'Asha', currentGradeLevel: '5' }, { studentId: 'z', studentName: 'Zara', currentGradeLevel: '5' }], grades: [grade('a', 90, { q: 9, r: 9 }), grade('z', 0, { q: 0, r: 0 })] }]])
const rows = [{ id: 'g5', title: 'Grade 5 B', courseId: 'c', courseName: 'Math', courseCode: 'M', grades: ['5'], isActive: true, enrolled: 2, prePrimary: false } as unknown as ClassroomRow]

describe('Insights', () => {
  it('explains it is classwork so far and shows the band', () => {
    render(<Insights schoolId="s" rows={rows} books={books} policy={policy} passMark={35} termName="First term" termId="t1" yearStart="2026-04-14" today="2026-11-18" courseId={null} prePrimaryUnjudged={false} />)
    expect(screen.getByText('Classwork marks so far, not the term result.')).toBeInTheDocument()
    const band = screen.getByRole('region', { name: 'First term classwork marks' })
    expect(within(band).getByText('45%')).toBeInTheDocument()
    expect(screen.getByText(/were at school on 96% of days|was at school on 96% of days/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: "Check Zara's marks" }).length).toBeGreaterThan(0)
  })

  it('says so when no classroom has marks', () => {
    render(<Insights schoolId="s" rows={rows} books={new Map()} policy={policy} passMark={35} termName="First term" termId="t1" yearStart="2026-04-14" today="2026-11-18" courseId={null} prePrimaryUnjudged={false} />)
    expect(screen.getByText('No classroom has marks in First term yet, so there is nothing to compare.')).toBeInTheDocument()
  })

  describe('pre-primary', () => {
    const ukgBooks = new Map<string, InsightsBook>([
      ...books,
      ['ukg', { roster: [{ studentId: 'u', studentName: 'Ujjwal', currentGradeLevel: 'UKG' }], grades: [grade('u', 20, { p: 2 })] }],
    ])
    const ukg = (unjudged: boolean) => ({ ...rows[0], id: 'ukg', title: 'World Around Us', courseId: 'w', courseName: 'World Around Us', courseCode: 'W', grades: ['UKG'], enrolled: 1, prePrimary: unjudged }) as ClassroomRow
    const show = (unjudged: boolean) =>
      render(<Insights schoolId="s" rows={[...rows, ukg(unjudged)]} books={ukgBooks} policy={policy} passMark={35} termName="First term" termId="t1" yearStart="2026-04-14" today="2026-11-18" courseId={null} prePrimaryUnjudged={unjudged} />)

    it('is judged with a letter while the server judges it', () => {
      show(false)
      expect(screen.getByRole('figure', { name: 'Students by letter: A 1, E 2' })).toBeInTheDocument()
      expect(screen.queryByText(/pre-primary student/)).not.toBeInTheDocument()
      const course = screen.getByRole('table', { name: 'By course' })
      expect(within(course).queryByText('Not judged')).not.toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: "Check Ujjwal's marks" }).length).toBeGreaterThan(0)
    })

    it('shows "Not judged" without a letter once pre-primary is not judged', () => {
      show(true)
      expect(screen.getByRole('figure', { name: 'Students by letter: A 1, E 1' })).toBeInTheDocument()
      expect(screen.getByText("1 pre-primary student isn't judged, so has no letter.")).toBeInTheDocument()
      const course = screen.getByRole('table', { name: 'By course' })
      expect(within(course).getByText('Not judged')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: "Check Ujjwal's marks" })).not.toBeInTheDocument()
    })
  })

  it('reads attendance only once every classroom has loaded', () => {
    const second = { ...rows[0], id: 'g6', title: 'Grade 6' } as ClassroomRow
    render(<Insights schoolId="s" rows={[...rows, second]} books={books} policy={policy} passMark={35} termName="First term" termId="t1" yearStart="2026-04-14" today="2026-11-18" courseId={null} prePrimaryUnjudged={false} />)
    expect(useStudentRates.mock.calls.at(-1)?.[4]).toBe(false)
  })
})
