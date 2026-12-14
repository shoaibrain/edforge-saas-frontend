/** The exam papers list needs ?schoolId=: without it the API answers 400 for a teacher (#1103). */
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({ api: {}, apiGet: vi.fn().mockResolvedValue({ items: [] }) }))

import { apiGet } from '../../lib/api'
import { getExamCourses } from '../academics.service'

describe('getExamCourses', () => {
  it('sends the school id', async () => {
    await getExamCourses('exam-1', 'school-1')
    expect(apiGet).toHaveBeenCalledWith('/academics/exams/exam-1/courses', { schoolId: 'school-1' })
  })
})
