import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type { AttentionItem } from '@/services/setup-attention.service'
import { attentionKey, attentionRows, groupClashes, openAttention } from '../attention'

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
  { kind: 'no_teacher', severity: 'check', sections: [sec('s5', '6B English')] },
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

  it('a class with no teacher is a check with a link to choose one (edforge#1770)', () => {
    const row = attentionRows([EVERY_KIND.at(-1)!], t, String)[0]!
    expect(row.kind).toBe('no_teacher')
    expect(row.mayLeave).toBe(true)
    expect(row.title).toBe('1 class has no teacher yet')
    expect(row.action.href).toContain('s5')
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

describe('the next step on each kind of problem (#1068)', () => {
  const rows = () => attentionRows(EVERY_KIND, t, String)
  const of = (kind: AttentionItem['kind']) => rows().find((r) => r.kind === kind)!

  it.each([
    ['inactive_teacher', 'Choose a teacher', '/academics/classrooms/s1/edit?focus=teachers'],
    ['untimed_period', 'Open Day shift', '/academics/setup/day'],
    ['teacher_clash', 'Review the 2 classes', '/academics/classrooms/7sci/edit?focus=teachers&queue=7sci,9eng'],
    ['no_meetings', 'Add periods', '/academics/classrooms/s3/edit?focus=week'],
    ['no_days_off', 'Add holidays', '/academics/setup/year?panel=holidays&select=holiday:new'],
    ['small_roster', 'Add students to 3A Computer', '/academics/classrooms/s4?tab=people&mode=add'],
    ['tax_ids', 'Enter PAN and VAT', '/settings/school?edit=tax'],
    ['grading_unconfirmed', 'Review grade bands and pass mark', '/academics/classrooms?tab=policies'],
    ['exam_not_ready', 'Open Third Term', '/academics/exams/e'],
  ] as const)('%s: "%s" opens the screen that fixes it', (kind, label, href) => {
    expect(of(kind).action).toEqual({ label, href })
  })

  it('walks through every class a resigned teacher still leads, the teacher step first', () => {
    const item = { ...EVERY_KIND[0]!, sections: [sec('a', 'Nur A'), sec('b', 'Nur B'), sec('c', 'LKG A')] } as AttentionItem
    const [row] = attentionRows([item], t, String)
    expect(row!.action).toEqual({ label: 'Choose teachers for 3 classes', href: '/academics/classrooms/a/edit?focus=teachers&queue=a,b,c' })
    expect(row!.children.map((c) => c.actions.map((a) => a.href))).toEqual([
      ['/academics/classrooms/a/edit?focus=teachers'],
      ['/academics/classrooms/b/edit?focus=teachers'],
      ['/academics/classrooms/c/edit?focus=teachers'],
    ])
  })

  it('offers each clashing class a teacher change and a time change', () => {
    const row = of('teacher_clash')
    expect(row.children[0]!.actions.map((a) => a.label)).toEqual(['Change teacher', 'Change time'])
    expect(row.children[0]!.actions[1]!.href).toBe('/academics/classrooms/7sci/edit?focus=week')
  })

  it('lets the school leave only a check as is, never a blocker', () => {
    expect(rows().filter((r) => r.mayLeave).map((r) => r.kind).sort()).toEqual(['exam_not_ready', 'grading_unconfirmed', 'no_days_off', 'no_teacher', 'small_roster', 'teacher_clash'])
  })

  it('keeps a problem the same while its classes are fixed one by one', () => {
    const before = EVERY_KIND[0]!
    const after = { ...before, sections: [] } as AttentionItem
    expect(attentionKey(after)).toBe(attentionKey(before))
  })

  it('counts the cards the list shows: clashes grouped, left-as-is checks out, blockers always in', () => {
    const items = [clash('check', 'a', 'b'), clash('check', 'a', 'c'), EVERY_KIND[0]!, EVERY_KIND[5]!]
    expect(items).toHaveLength(4)
    expect(openAttention(items, new Set())).toHaveLength(3)
    const left = new Set([attentionKey(groupClashes(items)[0]!), attentionKey(EVERY_KIND[0]!)])
    expect(openAttention(items, left).map((i) => i.kind)).toEqual(['inactive_teacher', 'small_roster'])
  })
})
