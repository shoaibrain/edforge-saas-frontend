import { describe, expect, it } from 'vitest'
import {
  buildStream,
  createPayload,
  dueState,
  formFromItem,
  markProgress,
  moveWithin,
  scheduleChange,
  scheduleInstant,
  scheduleParts,
  scheduleProblem,
  streamLook,
  typeCounts,
  updatePayload,
  validateEditor,
  type StreamItem,
  type StreamTopic,
} from './classwork'

const item = (id: string, over: Partial<StreamItem> = {}): StreamItem => ({
  itemId: id,
  type: 'assignment',
  title: id,
  sortOrder: 0,
  status: 'published',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  ...over,
})
const topics: StreamTopic[] = [
  { topicId: 't2', name: 'Unit 2', sortOrder: 1 },
  { topicId: 't1', name: 'Unit 1', sortOrder: 0 },
  { topicId: 't3', name: 'Empty', sortOrder: 2 },
]

describe('buildStream', () => {
  const items = [
    item('a', { topicId: 't1', sortOrder: 1 }),
    item('b', { topicId: 't1', sortOrder: 0, type: 'quiz' }),
    item('c', { topicId: 't2' }),
    item('d', { type: 'material' }),
    item('e', { topicId: 'gone' }),
  ]
  it('orders topics and items, keeps empty topics, and puts No topic last', () => {
    const s = buildStream(items, topics, {})
    expect(s.map((x) => x.topic?.name ?? 'none')).toEqual(['Unit 1', 'Unit 2', 'Empty', 'none'])
    expect(s[0].items.map((i) => i.itemId)).toEqual(['b', 'a'])
    expect(s[3].items.map((i) => i.itemId)).toEqual(['d', 'e'])
  })
  it('hides empty topics while filtering, and flattens by due date', () => {
    expect(buildStream(items, topics, { type: 'quiz' }).map((x) => x.topic?.name)).toEqual(['Unit 1'])
    const due = buildStream([item('x', { dueDate: '2026-12-01' }), item('y', { dueDate: '2026-11-20' }), item('z')], topics, { sort: 'due' })
    expect(due).toHaveLength(1)
    expect(due[0].items.map((i) => i.itemId)).toEqual(['y', 'x', 'z'])
  })
  it('counts types', () => {
    expect(typeCounts(items)).toEqual({ assignment: 3, quiz: 1, question: 0, material: 1 })
  })
})

describe('marks and the ribbon', () => {
  const roster = new Set(['s1', 's2', 's3'])
  const grades = [
    { studentId: 's1', assignments: [{ assignmentId: 'a', earnedPoints: 5 }] },
    { studentId: 's2', assignments: [{ assignmentId: 'a', isMissing: true }] },
    { studentId: 's3', assignments: [{ assignmentId: 'a' }] },
    { studentId: 'left', assignments: [{ assignmentId: 'a', earnedPoints: 3 }] },
  ]
  it('counts marks, Missing and Excused for students on the roster', () => {
    expect(markProgress('a', grades, roster)).toEqual({ linked: true, marked: 2, total: 3 })
    expect(markProgress('zzz', grades, roster)).toEqual({ linked: false, marked: 0, total: 3 })
  })
  it('counts marks to enter, due this week and drafts', () => {
    const items = [item('a'), item('b', { dueDate: '2026-11-20' }), item('c', { status: 'draft', dueDate: '2026-11-19' }), item('d', { type: 'question' })]
    const progress = new Map([['a', markProgress('a', grades, roster)], ['b', markProgress('b', grades, roster)]])
    expect(streamLook(items, progress, '2026-11-18')).toEqual({ marksToEnter: 1, itemsToMark: 1, dueSoon: 1, drafts: 1 })
    expect(dueState('2026-11-17', '2026-11-18')).toBe('over')
    expect(dueState('2026-11-25', '2026-11-18')).toBe('soon')
    expect(dueState('2026-11-26', '2026-11-18')).toBe('later')
  })
})

describe('moving and saving', () => {
  it('moves within a section and refuses past the ends', () => {
    const list = [item('a'), item('b'), item('c')]
    expect(moveWithin(list, 1, -1, (x) => x.itemId)).toEqual([{ id: 'b', sortOrder: 0 }, { id: 'a', sortOrder: 1 }, { id: 'c', sortOrder: 2 }])
    expect(moveWithin(list, 0, -1, (x) => x.itemId)).toBeNull()
  })

  it('validates the title and points', () => {
    const f = formFromItem(item('a'))
    expect(validateEditor({ ...f, title: ' ' })).toEqual({ title: 'required' })
    expect(validateEditor({ ...f, possiblePoints: '-1' })).toEqual({ possiblePoints: 'invalid' })
    expect(validateEditor({ ...f, type: 'material', possiblePoints: 'x' })).toEqual({})
  })

  it('creates questions and materials without points, due date or category', () => {
    const f = { type: 'material' as const, title: ' Notes ', description: '', topicId: '', dueDate: '2026-12-01', possiblePoints: '100', categoryId: 'hw', purpose: 'formative' as const }
    expect(createPayload(f, 'draft')).toEqual({ type: 'material', title: 'Notes', description: undefined, topicId: undefined, dueDate: undefined, possiblePoints: undefined, categoryId: undefined, categoryName: undefined, assessmentCategory: undefined, status: 'draft' })
  })

  it('keeps a scheduled item scheduled and sends cleared fields so they stick', () => {
    const scheduled = item('a', { status: 'scheduled', description: 'Read p.4', dueDate: '2026-12-01', possiblePoints: 20, topicId: 't1' })
    const f = { ...formFromItem(scheduled), description: '', dueDate: '', possiblePoints: '', topicId: '' }
    expect(updatePayload(scheduled, f)).toEqual({ description: '', topicId: null, dueDate: null, possiblePoints: null })
    expect(updatePayload(scheduled, formFromItem(scheduled), 'published')).toEqual({ status: 'published' })
  })
})

describe('publish time', () => {
  it('reads a day and time on the school clock as the UTC instant, and back', () => {
    expect(scheduleInstant('2026-12-01', '08:00', 'Asia/Kathmandu')).toBe('2026-12-01T02:15:00.000Z')
    expect(scheduleParts('2026-12-01T02:15:00.000Z', 'Asia/Kathmandu')).toEqual({ day: '2026-12-01', time: '08:00' })
    expect(scheduleInstant('2026-12-01', '00:10', 'Asia/Kathmandu')).toBe('2026-11-30T18:25:00.000Z')
    expect(scheduleParts('2026-11-30T18:25:00.000Z', 'Asia/Kathmandu')).toEqual({ day: '2026-12-01', time: '00:10' })
  })

  it('follows a zone with daylight saving', () => {
    expect(scheduleInstant('2026-07-01', '09:00', 'America/New_York')).toBe('2026-07-01T13:00:00.000Z')
    expect(scheduleInstant('2026-12-01', '09:00', 'America/New_York')).toBe('2026-12-01T14:00:00.000Z')
  })

  it('needs both parts and a time after now', () => {
    const now = new Date('2026-12-01T02:00:00.000Z')
    expect(scheduleProblem('', '08:00', 'Asia/Kathmandu', now)).toBe('missing')
    expect(scheduleProblem('2026-12-01', '', 'Asia/Kathmandu', now)).toBe('missing')
    expect(scheduleProblem('2026-12-01', '07:45', 'Asia/Kathmandu', now)).toBe('past')
    expect(scheduleProblem('2026-12-01', '08:00', 'Asia/Kathmandu', now)).toBeNull()
  })

  it('sends a new time, null to unschedule, or nothing', () => {
    expect(scheduleChange(undefined, '2026-12-01T02:15:00.000Z')).toEqual({ scheduledAt: '2026-12-01T02:15:00.000Z' })
    expect(scheduleChange('2026-12-01T02:15:00.000Z', '2026-12-01T02:15:00.000Z')).toEqual({})
    expect(scheduleChange('2026-12-01T02:15:00.000Z', null)).toEqual({ scheduledAt: null })
    expect(scheduleChange(undefined, null)).toEqual({})
  })
})
