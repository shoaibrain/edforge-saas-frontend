import { describe, expect, it } from 'vitest'

import { classGroups, fromEditable, holdsOf, maskedNumber, noteDay, queueView, sendPlan, toEditable } from '../model'

const rec = (studentId: string, sectionId: string, status = 'absent') => ({ studentId, studentName: studentId.toUpperCase(), status, ownerSectionId: sectionId })
const classes = [
  { sectionId: 's10', sectionName: 'Grade 10 A', gradeLevel: '10' },
  { sectionId: 's2', sectionName: 'Grade 2', gradeLevel: '2' },
  { sectionId: 's7', sectionName: 'Grade 7 A', gradeLevel: '7' },
]

describe('absence notes model', () => {
  it('lists absent children by grade and leaves out an unfinished class and the excused', () => {
    const groups = classGroups([rec('a', 's10'), rec('b', 's2'), rec('c', 's7'), rec('d', 's2', 'excused'), rec('b', 's2')], classes, new Set(['s7']), new Map())
    expect(groups.map((g) => [g.label, g.children.map((c) => c.studentId)])).toEqual([['Grade 2', ['b']], ['Grade 10 A', ['a']]])
  })

  it('takes reachability from the dry run and ignores its SMS consent reasons', () => {
    const holds = holdsOf({ recipients: [{ studentId: 'a', reason: 'no_consent' }, { studentId: 'b', reason: 'contact_restricted' }, { studentId: 'c', reason: 'not_absent' }] } as never)
    expect([...holds]).toEqual([['b', 'restricted'], ['c', 'here']])
  })

  it('never names a child marked present since, or one left out, and counts only reachable families', () => {
    const groups = classGroups([rec('a', 's2'), rec('b', 's2'), rec('c', 's2'), rec('d', 's2')], classes, new Set(), new Map([['b', 'restricted'], ['c', 'here']] as const))
    const plan = sendPlan(groups, new Set(['d']))
    expect(plan.studentIds).toEqual(['a', 'b'])
    expect(plan.reachable).toBe(1)
    expect(plan.unreachable.map((c) => c.studentId)).toEqual(['b'])
  })

  it('never makes a blocked family the one to message, even with a link', () => {
    const item = (party: string, extra: object) => ({ sendId: 's', party, queuedAt: '2027-02-10T16:00:00Z', title: 't', ...extra })
    const view = queueView([item('1', { link: 'https://wa.me/19705550100', blockedReason: 'contact_restricted' }), item('2', { link: 'https://wa.me/19705550101' })], [])
    expect(view.current?.party).toBe('2')
    expect(view.blocked.map((i) => i.party)).toEqual(['1'])
  })

  it('shows no more of a number than its area code and last four digits, keeps the note’s two slots and writes the short day', () => {
    expect(maskedNumber('https://wa.me/19705550128?text=x')).toBe('(970) •••-0128')
    expect(maskedNumber('https://wa.me/4400128?text=x')).toBe('•••-0128')
    expect(maskedNumber(undefined)).toBeNull()
    expect(fromEditable(toEditable('{studentFirstName} on {date}'))).toBe('{studentFirstName} on {date}')
    expect(noteDay('2027-02-10')).toBe('Wednesday, Feb 10, 2027')
  })
})
