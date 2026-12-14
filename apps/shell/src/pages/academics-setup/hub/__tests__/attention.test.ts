import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type { AttentionItem } from '@/services/setup-attention.service'
import { attentionRows, groupClashes } from '../attention'

const sec = (sectionId: string, name: string, enrolled?: number) => ({ sectionId, name, gradeLevels: ['3'], ...(enrolled !== undefined && { enrolled }) })
const clash = (severity: 'blocker' | 'check', a: string, b: string): AttentionItem => ({
  kind: 'teacher_clash',
  severity,
  staffId: 'sunil',
  staffName: 'Sunil Jha',
  periodName: 'Morning 3',
  weekdays: [0, 1, 2],
  sections: [sec(a, a.toUpperCase()), sec(b, b.toUpperCase())],
})

const EVERY_KIND: AttentionItem[] = [
  { kind: 'inactive_teacher', severity: 'blocker', staffId: 'a', staffName: 'Anjali Yadav', employmentStatus: 'resigned', sections: [sec('s1', '1A Nepali')] },
  { kind: 'untimed_period', severity: 'blocker', classPeriodId: 'p2', periodName: 'Period 2', bellScheduleId: 'b1', bellName: 'Day shift', weekdays: [0], sections: [sec('s2', '3A Math')] },
  clash('check', '7sci', '9eng'),
  { kind: 'no_meetings', severity: 'blocker', sections: [sec('s3', '9 English')] },
  { kind: 'no_days_off', severity: 'check', academicYearId: 'y', sections: [] },
  { kind: 'small_roster', severity: 'check', sectionNumber: '3A', groupSize: 24, sections: [sec('s4', '3A Computer', 10)] },
  { kind: 'tax_ids', severity: 'blocker', pan: 'placeholder', vat: 'ok', sections: [] },
  { kind: 'grading_unconfirmed', severity: 'check', policyId: null, policyName: null, passMark: null, sections: [] },
  { kind: 'exam_not_ready', severity: 'check', examId: 'e', examName: 'Third Term', startDate: '2027-01-05', papers: 3, status: 'draft', sections: [] },
] as AttentionItem[]

let t: (key: string, values?: Record<string, unknown>) => string

beforeAll(async () => {
  const i18n = initI18n()
  await i18n.changeLanguage('en')
  t = (key, values) => i18n.t(`scheduling:${key}`, values)
})

describe('attentionRows (#1062)', () => {
  it.each(['en', 'ne'])('leaves no {{placeholder}} in any kind of row (%s)', async (lng) => {
    const i18n = initI18n()
    await i18n.changeLanguage(lng)
    const rows = attentionRows(EVERY_KIND, (key, values) => i18n.t(`scheduling:${key}`, values), String)
    expect(rows).toHaveLength(EVERY_KIND.length)
    for (const row of rows) for (const text of [row.title, row.detail, ...row.children.map((c) => c.subtitle ?? '')]) expect(text).not.toMatch(/\{\{|\}\}/)
    await i18n.changeLanguage('en')
  })

  it('names the class group in the small-class text', () => {
    const row = attentionRows([EVERY_KIND[5]!], t, String)[0]!
    expect(row.detail).toBe('Other 3A classes have 24. Add any students who are missing, or leave it if the class is optional.')
  })

  it('asks the school to confirm a co-teacher clash, and tells it to fix a lead-teacher clash', () => {
    const [check] = attentionRows([clash('check', '7sci', '9eng')], t, String)
    expect(check!.detail).toBe('Sunil Jha is listed in 7SCI, 9ENG at the same time. If that is the plan, such as team teaching or a support teacher, leave it. If not, give one class another teacher or time.')
    const [blocker] = attentionRows([clash('blocker', '7sci', '9eng')], t, String)
    expect(blocker!.detail).toMatch(/^7SCI, 9ENG meet at the same time, and Sunil Jha leads them\./)
  })

  it('shows one teacher in three classes at one period as one card listing every class', () => {
    const items = groupClashes([clash('check', 'a', 'b'), clash('blocker', 'a', 'c'), clash('check', 'b', 'c'), { ...clash('check', 'a', 'd'), periodName: 'Morning 4' } as AttentionItem])
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ severity: 'blocker', sections: [{ sectionId: 'a' }, { sectionId: 'b' }, { sectionId: 'c' }] })
    const [row] = attentionRows(items.slice(0, 1), t, String)
    expect(row!.title).toBe('Sunil Jha is in 3 classes at Morning 3')
    expect(row!.children.map((c) => c.key)).toEqual(['a', 'b', 'c'])
  })
})
