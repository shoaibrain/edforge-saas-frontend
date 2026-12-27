/// <reference types="@testing-library/jest-dom" />
/**
 * The quick look's parent number: the detail read's, else the one the list row
 * carries beside the guardians (a teacher gets 403 on the detail read).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { StudentsPersona } from '../../../../lib/school/students-list'
import { StudentQuickLook } from '../StudentQuickLook'
import type { StudentRow } from '../useStudentsList'

const detail = vi.hoisted(() => ({ value: {} as { data?: unknown; error?: Error } }))
// The mark across brothers and sisters has its own tests; here only this record's own.
const sibling = vi.hoisted(() => ({ may: 'allowed' }))
vi.mock('../../../../hooks/useGuardianReach', () => ({ useGuardianReach: () => (g: { contactRestricted?: boolean }) => (g.contactRestricted ? 'restricted' : sibling.may) }))
vi.mock('../../../../hooks/useStudents', () => ({ useStudent: () => detail.value }))

const mother = { isPrimary: true, relationship: 'mother', firstName: 'Ruth', lastName: 'Carter' }
const relation = 'studentsList.ql.relation.mother'
const hers = { guardianName: 'Ruth Carter', guardianRelationship: 'mother', guardianPhone: '(970) 555-0110' }

const row = (extra: Record<string, unknown> = {}, o: Partial<StudentRow> = {}): StudentRow => ({
  id: '0412',
  student: { studentId: '0412', firstName: 'Ethan', lastName: 'Carter', studentNumber: 'ID 2024-0412', status: 'active', guardians: [mother], ...extra } as never,
  name: 'Ethan Carter',
  grade: '8',
  section: { sectionId: 's-8B', grade: '8', letter: 'B', register: true },
  attendance: null,
  review: [],
  leftThisYear: false,
  duplicateOf: null,
  joined: null,
  added: null,
  pair: null,
  ...o,
})

const show = (r: StudentRow, persona: StudentsPersona) =>
  render(<StudentQuickLook row={r} persona={persona} t={(key) => key} formatNumber={String} formatDay={String} classOf={() => 'Grade 8 B'} onClose={() => {}} onOpenRecord={() => {}} recordHref="/academics/students/0412" />)

/** The line under the parent's name. */
const parentLine = () => screen.getByText('Ruth Carter').parentElement!.querySelector('span')!
const call = () => screen.queryByRole('link', { name: /studentsList\.ql\.call/ })

beforeEach(() => {
  sibling.may = 'allowed'
  detail.value = { error: Object.assign(new Error('Forbidden'), { status: 403 }) }
})

describe('StudentQuickLook parent number', () => {
  it.each(['restricted', 'unchecked', 'unknown'])('offers a leader no number when the brothers and sisters answer %s', (may) => {
    sibling.may = may
    show(row(hers), 'principal')
    expect(call()).toBeNull()
    expect(document.body).not.toHaveTextContent('555')
    expect(document.body).not.toHaveTextContent('0110')
  })

  it("shows a teacher the row's number, masked, when the detail read is refused", () => {
    show(row(hers), 'teacher')
    expect(parentLine()).toHaveTextContent(`${relation} · (970) •••-0110`, { normalizeWhitespace: true })
    expect(document.body).not.toHaveTextContent('555')
    expect(call()).toBeNull()
  })

  it('keeps a number the server masked masked, with nothing to dial, even for a leader', () => {
    show(row({ ...hers, guardianPhone: '*******1234', guardianPhoneMasked: true }), 'principal')
    expect(parentLine().textContent).toBe(`${relation} · •••-1234`)
    expect(call()).toBeNull()
  })

  it('shows no number and no separator when the row carries none', () => {
    show(row(), 'teacher')
    expect(parentLine().textContent).toBe(relation)
    expect(call()).toBeNull()
  })

  it("lets a leader call the row's number when the detail has none", () => {
    detail.value = { data: row().student }
    show(row(hers), 'principal')
    expect(call()).toHaveAttribute('href', 'tel:9705550110')
    expect(parentLine().textContent).toBe(relation)
  })

  it("prefers the detail's number to the row's", () => {
    detail.value = { data: row({ guardians: [{ ...mother, phone: '(970) 555-0199' }] }).student }
    show(row(hers), 'principal')
    expect(call()).toHaveAttribute('href', 'tel:9705550199')
  })

  it('shows no number while the record is under duplicate review', () => {
    detail.value = { data: row({ guardians: [{ ...mother, phone: '(970) 555-0199' }] }).student }
    show(row(hers, { pair: { key: 'p1', kept: true }, review: ['duplicate'] }), 'principal')
    expect(parentLine().textContent).toBe(relation)
    expect(call()).toBeNull()
  })

  it('shows no number to a row that does not say whose it is', () => {
    show(row({ guardianPhone: '(970) 555-0110' }), 'teacher')
    expect(parentLine().textContent).toBe(relation)
    expect(document.body).not.toHaveTextContent('0110')
  })

  it("names the number's own guardian when the row's differs from the primary", () => {
    show(row({ guardianName: 'Owen Carter', guardianRelationship: 'father', guardianPhone: '(970) 555-0199' }), 'teacher')
    expect(screen.getByText('Owen Carter').parentElement!.textContent).toContain('studentsList.ql.relation.father · (970) •••-0199')
    expect(screen.queryByText('Ruth Carter')).toBeNull()
  })

  it("never puts the row's number beside a contact-restricted guardian", () => {
    detail.value = { data: row({ guardians: [{ ...mother, contactRestricted: true }] }).student }
    show(row(hers), 'principal')
    expect(parentLine().textContent).toBe(relation)
    expect(call()).toBeNull()
  })

  it('warns beside a number that is "no contact" on another record', () => {
    detail.value = { data: row({ guardians: [{ ...mother, phone: '(970) 555-0199', contactRestrictedElsewhere: true }] }).student }
    show(row(hers), 'principal')
    expect(screen.getByText('guardian.contactElsewhere')).toBeInTheDocument()
    expect(screen.queryByText('guardian.contactRestricted')).toBeNull()
  })
})
