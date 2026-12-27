import { describe, expect, it } from 'vitest'
import type { ScoreSheetResponseDto } from '@aibrains/shared-types'
import { classPapers } from '../stage'

const sheet = (examCourseId: string, sectionId: string, part: string, state: ScoreSheetResponseDto['state'], courseName: string, sectionName: string) =>
  ({ examCourseId, sectionId, part, state, courseName, sectionName, allowed: [], history: [] }) as unknown as ScoreSheetResponseDto

describe('class papers', () => {
  it('is one row per paper and class, as far as its furthest-behind part, in course and class order', () => {
    const rows = classPapers([
      sheet('sci', 'b', 'theory', 'submitted', 'Science', '10 A'),
      sheet('sci', 'b', 'practical', 'entering', 'Science', '10 A'),
      sheet('math', 'c', 'whole', 'checked', 'Math', '10 A'),
      sheet('math', 'd', 'whole', 'submitted', 'Math', '9 B'),
    ])
    expect(rows.map((r) => [r.courseName, r.sectionName, r.stage, r.parts.length])).toEqual([
      ['Math', '9 B', 'submitted', 1],
      ['Math', '10 A', 'checked', 1],
      ['Science', '10 A', 'entering', 2],
    ])
  })
})
