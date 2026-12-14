import { describe, expect, it } from 'vitest'
import type { AttendanceBacklogResponseDto } from '@aibrains/shared-types'
import { backlogOf } from './attendance-backlog'

const section = (sectionId: string) => ({ sectionId, sectionName: sectionId }) as AttendanceBacklogResponseDto['days'][number]['sections'][number]

describe('backlogOf', () => {
  it('counts a classroom missed on several days once as a classroom, and per day as classroom-days', () => {
    const data = {
      view: 'backlog',
      windowDays: 5,
      days: [
        { date: '2026-06-02', sections: [section('a'), section('b')] },
        { date: '2026-06-01', sections: [section('a')] },
      ],
    } as unknown as AttendanceBacklogResponseDto
    expect(backlogOf(data, null)).toMatchObject({ state: 'ready', missing: 3, classrooms: 2, windowDays: 5 })
  })
})
