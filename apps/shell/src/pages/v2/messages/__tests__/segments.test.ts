import { describe, expect, it } from 'vitest'
import type { Conversation } from '@edforge/api-client/hooks'
type ConversationMember = Conversation['members'][number]
import {
  canReply,
  openingSegment,
  segmentOf,
  segmentsFor,
  showsSegmentControl,
  sortIntoSegments,
} from '../segments'

const SCHOOL = '11111111-1111-4111-8111-111111111111'
const KID = '22222222-2222-4222-8222-222222222222'
const staff = (id: string): ConversationMember => ({ party: { kind: 'staff', id } })
const guardian = (id: string): ConversationMember => ({ party: { kind: 'guardian', id } })
const student = (id: string): ConversationMember => ({ party: { kind: 'student', id } })
const office: ConversationMember = { party: { kind: 'office', id: SCHOOL }, label: 'School office' }

let n = 0
const convo = (members: ConversationMember[], over: Partial<Conversation> = {}): Conversation => ({
  conversationId: `c${++n}`,
  schoolId: SCHOOL,
  kind: members.length > 2 ? 'group' : 'direct',
  members,
  lastSeq: 1,
  lastMessageAt: `2027-02-10T16:${String(n).padStart(2, '0')}:00.000Z`,
  lastMessagePreview: 'x',
  unread: 0,
  createdAt: '2027-02-01T16:00:00.000Z',
  ...over,
})

describe('segment sets (DR-072 merge 3, R-8)', () => {
  it('names each role’s segments in its own order', () => {
    expect(segmentsFor('parent')).toEqual(['school', 'teachers', 'office'])
    expect(segmentsFor('student')).toEqual(['school', 'teachers'])
    expect(segmentsFor('teacher')).toEqual(['families', 'colleagues', 'school'])
    expect(segmentsFor('staff')).toEqual(['office', 'colleagues', 'school'])
    expect(segmentsFor('principal')).toEqual(['colleagues', 'office'])
    expect(segmentsFor('vice-principal')).toEqual(['colleagues', 'office'])
    expect(segmentsFor('admin')).toEqual(['office'])
    for (const p of ['accountant', 'nurse', 'counselor', 'warden'] as const) expect(segmentsFor(p)).toEqual(['colleagues'])
  })

  it('draws no control for one segment', () => {
    for (const p of ['accountant', 'admin', 'counselor', 'nurse', 'warden'] as const) expect(showsSegmentControl(p)).toBe(false)
    for (const p of ['parent', 'student', 'teacher', 'staff', 'principal', 'vice-principal'] as const) expect(showsSegmentControl(p)).toBe(true)
  })

  it('opens on the first segment, or the one asked for only if the person has it', () => {
    expect(openingSegment('teacher')).toBe('families')
    expect(openingSegment('teacher', 'colleagues')).toBe('colleagues')
    expect(openingSegment('parent', 'colleagues')).toBe('school')
    expect(openingSegment('nurse', 'office')).toBe('colleagues')
  })
})

describe('which segment a conversation sits in', () => {
  const colleagues = convo([staff('s03'), staff('s06')])
  const family = convo([staff('s03'), guardian('g1')], { studentId: KID })
  const pupil = convo([staff('s03'), student(KID)], { studentId: KID })
  const officeThread = convo([guardian('g1'), office], { studentId: KID })

  it('reads the same thread from each chair', () => {
    expect(segmentOf(colleagues, 'teacher')).toBe('colleagues')
    expect(segmentOf(family, 'teacher')).toBe('families')
    expect(segmentOf(family, 'parent')).toBe('teachers')
    expect(segmentOf(pupil, 'student')).toBe('teachers')
    expect(segmentOf(officeThread, 'parent')).toBe('office')
    expect(segmentOf(officeThread, 'staff')).toBe('office')
    expect(segmentOf(officeThread, 'admin')).toBe('office')
  })

  it('hides a thread the person’s segments do not hold', () => {
    expect(segmentOf(family, 'staff')).toBeNull()
    expect(segmentOf(officeThread, 'teacher')).toBeNull()
    expect(segmentOf(colleagues, 'admin')).toBeNull()
  })

  it('keeps a student’s office thread, so history stays when the school stops taking messages', () => {
    expect(segmentOf(officeThread, 'student')).toBe('office')
    expect(segmentsFor('student', true)).toEqual(['school', 'teachers', 'office'])
  })
})

describe('each segment’s list and unread count', () => {
  it('counts a conversation once even when two pages both carry it', () => {
    const dup = convo([staff('s03'), staff('s06')], { unread: 2 })
    expect(sortIntoSegments([dup, { ...dup }], 'nurse').unread.colleagues).toBe(1)
  })

  it('never counts below zero', () => {
    expect(sortIntoSegments([convo([staff('a'), staff('b')], { unread: -3 })], 'teacher').unread.colleagues).toBe(0)
  })

  it('sorts each segment newest first', () => {
    const older = convo([staff('a'), staff('b')], { lastMessageAt: '2027-02-09T16:00:00.000Z' })
    const newer = convo([staff('a'), staff('c')], { lastMessageAt: '2027-02-10T17:00:00.000Z' })
    expect(sortIntoSegments([older, newer], 'nurse').bySegment.colleagues.map((c) => c.conversationId)).toEqual([newer.conversationId, older.conversationId])
  })
})

describe('what each segment lets a person do', () => {
  it('has no reply field on School, nor for a read-only member', () => {
    expect(canReply('school')).toBe(false)
    expect(canReply('teachers', { readOnly: true })).toBe(false)
    expect(canReply('teachers', {})).toBe(true)
  })
})
