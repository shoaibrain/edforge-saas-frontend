import { describe, expect, it } from 'vitest'
import type { CourseResponseDto } from '@aibrains/shared-types'
import { openDays, planOneExam } from '../../../../lib/exams/plan-one'

const course = (courseId: string, courseName: string, subjectArea: string, grade: string) => ({ courseId, courseName, courseCode: courseId, subjectArea, gradeLevels: [grade], credits: 1, isActive: true }) as unknown as CourseResponseDto
const weekend = (day: string) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())

describe('planOneExam', () => {
  it('skips closed days', () => {
    expect(openDays('2027-02-12', 3, (d) => weekend(d) || d === '2027-02-15')).toEqual(['2027-02-12', '2027-02-16', '2027-02-17'])
  })

  it('sits one subject a day for every chosen grade, each grade at its shift', () => {
    const plan = planOneExam({
      courses: [course('e8', 'English', 'english_language_arts', '8'), course('m8', 'Math', 'mathematics', '8'), course('e9', 'English', 'english_language_arts', '9'), course('e4', 'English', 'english_language_arts', '4')],
      grades: ['8', '9'],
      startDate: '2027-02-12',
      passPct: 60,
      closed: weekend,
      sitting: (g) => (g.includes('9') ? { startTime: '10:00', endTime: '12:30' } : { startTime: '13:00', endTime: '15:30' }),
    })
    expect(plan.papers.map((p) => [p.courseId, p.sittingDate, p.startTime]).sort()).toEqual([['e8', '2027-02-12', '13:00'], ['e9', '2027-02-12', '10:00'], ['m8', '2027-02-15', '13:00']])
    expect(plan.days[0]!.byGrade.get('9')).toBe('English')
    expect([plan.startDate, plan.endDate]).toEqual(['2027-02-12', '2027-02-15'])
  })
})
