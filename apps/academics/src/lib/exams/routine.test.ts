import { describe, expect, it } from 'vitest'
import type { CourseResponseDto, ExamCourseResponseDto } from '@aibrains/shared-types'
import { clockLabel, dayHead, daySpan, examRoutine } from './routine'

const course = (courseId: string, courseName: string, gradeLevels: string[]) => ({ courseId, courseName, gradeLevels }) as CourseResponseDto
const paper = (examCourseId: string, courseId: string, extra: Partial<ExamCourseResponseDto> = {}) => ({ examCourseId, courseId, maxMarks: 100, passingMarks: 35, ...extra }) as ExamCourseResponseDto

describe('examRoutine', () => {
  it('puts each paper on its day in grade order and keeps undated papers apart', () => {
    const r = examRoutine(
      [
        paper('a', 'eng-7', { sittingDate: '2026-12-20', startTime: '10:00', endTime: '12:30' }),
        paper('b', 'eng-6', { sittingDate: '2026-12-20', startTime: '10:00', endTime: '12:30' }),
        paper('c', 'nep-6', { sittingDate: '2026-12-21' }),
        paper('d', 'sci-6'),
      ],
      [course('eng-6', 'English', ['6']), course('eng-7', 'English', ['7']), course('nep-6', 'Nepali', ['6']), course('sci-6', 'Science', ['6'])],
      ['6', '7'],
      ['6', '7'],
    )
    expect(r.days.map((d) => [d.date, d.papers.map((p) => p.examCourseId)])).toEqual([
      ['2026-12-20', ['b', 'a']],
      ['2026-12-21', ['c']],
    ])
    expect(r.undated.map((p) => p.subject)).toEqual(['Science'])
    expect(r.grades).toEqual(['6', '7'])
  })
})

describe('routine dates', () => {
  it('heads a day in the Shell form, Bikram Sambat first', () => {
    expect(dayHead('2026-12-20', 'bikram_sambat', 'en')).toMatchObject({ weekday: 'Sunday', short: 'Sun', date: '5 Poush · 20 December', day: '5', month: 'Poush' })
    expect(dayHead('2026-12-20', 'gregorian', 'en').date).toBe('December 20')
  })

  it('spans an exam in one month or across two', () => {
    expect(daySpan('2026-12-20', '2026-12-27', 'bikram_sambat', 'en')).toMatchObject({ from: '5', to: '12', month: 'Poush' })
    expect(daySpan('2026-12-14', '2026-12-17', 'bikram_sambat', 'en')).toEqual({ from: '28', to: '2', fromMonth: 'Mangsir', toMonth: 'Poush' })
  })

  it('reads a time as the clock says it', () => {
    expect(clockLabel('10:00', 'en')).toBe('10:00 AM')
    expect(clockLabel('13:30', 'en')).toBe('1:30 PM')
  })
})
