import { describe, expect, it } from 'vitest'
import { approvalInboxResponseSchema, sectionsSummaryResponseSchema } from '@aibrains/shared-types'
import { GROUP, groupInbox, groupOverview, groupSections } from './group'

describe('the organization’s three schools', () => {
  it('adds up to the figures All schools draws', () => {
    const days = GROUP.map((s) => groupOverview(s).todaySummary!)
    expect(days.reduce((n, d) => n + Math.round((d.totalRecorded * d.markedRate!) / 100), 0)).toBe(1456)
    expect(days.reduce((n, d) => n + d.totalStudents, 0)).toBe(1590)
    expect(GROUP.reduce((n, s) => n + s.collected, 0)).toBe(14_280_000)
    expect(GROUP.reduce((n, s) => n + s.billed, 0)).toBe(19_600_000)
  })

  it('is shaped as the server answers, with every student in one classroom', () => {
    for (const s of GROUP) {
      const sections = sectionsSummaryResponseSchema.parse(groupSections(s))
      expect(sections.items.reduce((n, c) => n + c.studentCount, 0)).toBe(s.students)
      expect(approvalInboxResponseSchema.parse(groupInbox(s, s.id)).total).toBe(s.staffLeave + s.studentLeave)
    }
  })
})
