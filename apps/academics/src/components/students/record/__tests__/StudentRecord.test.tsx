/**
 * The record shows a reader only their rows. A field the server leaves out
 * reads "Not shown to you", never "No" or "None", and a contact-restricted
 * guardian never gets Call.
 */
import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { recordSees, term } from '../../../../lib/school/record'
import type { StudentRecordData } from '../useStudentRecord'

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a>{children}</a> }))
vi.mock('@edforge/abac', async () => ({ ABACContext: (await import('react')).createContext(undefined), usePermission: () => false, usePersonas: () => [] }))
vi.mock('../../../../lib/i18n', () => ({
  useAcademicsI18n: () => ({ t: (key: string) => key, i18n: { t: (key: string) => key, language: 'en' }, formatDate: (d: string) => d, formatNumber: (n: number) => String(n), locale: 'en' }),
}))
const absence = vi.hoisted(() => ({ homeroom: false, saving: false, save: vi.fn(), asked: [] as readonly string[] }))
vi.mock('../useAbsenceReason', () => ({ useAbsenceReason: ({ classroomIds }: { classroomIds: readonly string[] }) => ((absence.asked = classroomIds), absence) }))
const dock = vi.hoisted(() => ({ back: undefined as unknown }))
vi.mock('@edforge/config/dock-place', async (actual) => {
  const ui = await actual<typeof DockPlace>()
  return { ...ui, useDockPlace: (place: Parameters<typeof ui.useDockPlace>[0]) => { dock.back = place?.back; ui.useDockPlace(place) } }
})
const sendReminder = vi.fn()
vi.mock('@edforge/finance-services', () => ({
  useFinanceSwitches: (schoolId: string) => ({ data: schoolId ? { finRemindSend: true } : undefined }),
  useSendFeeReminders: () => ({ mutate: sendReminder, isPending: false }),
}))
vi.mock('../../../../hooks/useFamily', () => ({ useStudentFamily: () => ({ data: { siblings: [] } }) }))
const reads = vi.hoisted(() => ({ guardians: [] as object[], in: true, failed: false }))
vi.mock('../../../../hooks/useContactReach', async () => {
  const { mayReachContact } = await import('@edforge/types')
  return { useContactReach: () => ({ known: reads.in, failed: reads.failed, mayReach: (c: object) => mayReachContact(c, reads.guardians) }) }
})

const navigateApp = vi.hoisted(() => vi.fn())
vi.mock('@edforge/config/school-context-channel', async (orig) => ({ ...(await orig<Record<string, unknown>>()), navigateApp }))
const counter = vi.hoisted(() => ({ takes: false }))
vi.mock('../../../../lib/school/counter', () => ({ useTakesPaymentFromRecord: () => counter.takes }))

import { StudentRecord } from '../StudentRecord'
import type * as DockPlace from '@edforge/config/dock-place'

const student = {
  studentId: 's-1',
  schoolId: 'school-1',
  firstName: 'Maya',
  lastName: 'Carter',
  fullName: 'Maya Carter',
  currentGradeLevel: '8',
  status: 'active',
  guardians: [
    { guardianId: 'g1', firstName: 'Sarah', lastName: 'Carter', relationship: 'mother', phone: '555-0100', isPrimary: true, contactRestricted: false },
    { guardianId: 'g2', firstName: 'Dale', lastName: 'Carter', relationship: 'father', phone: '555-0101', isPrimary: false, contactRestricted: true },
  ],
} as never

const data = (persona: StudentRecordData['persona']): StudentRecordData => ({
  schoolId: 'school-1',
  persona,
  sees: recordSees(persona),
  today: '2027-02-10',
  term: null,
  marksFailed: false,
  lateFailed: false,
  cards: [],
  cardsFailed: false,
  cardsPending: false,
  periodStart: undefined,
  examName: () => undefined,
  upcoming: [],
  homework: [],
  comingFailed: false,
  periodsFailed: false,
  money: null,
  moneyFailed: false,
  alert: null,
  alertFailed: false,
  writesAlert: false,
  alertLoading: false,
})

const show = (persona: StudentRecordData['persona'], page: Parameters<typeof StudentRecord>[0]['page'], record = student) =>
  render(<StudentRecord student={record} data={data(persona)} page={page} actions={[]} canEdit={false} />)

const papers = vi.hoisted(() => ({ items: [] as unknown[] }))
vi.mock('../../../../hooks/useStudentDocuments', () => ({
  useStudentDocuments: () => ({ data: { items: papers.items }, isError: false }),
}))

describe('student record', () => {
  it('lists an exam ahead under Coming up, and draws nothing when there is none', () => {
    show('teacher', null)
    expect(screen.queryByText('studentRecord.comingUp')).not.toBeInTheDocument()
    cleanup()
    const upcoming = [{ examId: 'e1', examName: 'Winter term exams', startDate: '2027-02-12', papers: 5 }] as never
    render(<StudentRecord student={student} data={{ ...data('teacher'), upcoming }} page={null} actions={[]} canEdit={false} />)
    expect(screen.getByText('Winter term exams')).toBeInTheDocument()
  })

  it('lists the homework due next, with its subject', () => {
    const homework = [{ itemId: 'w1', sectionId: 'sec-1', title: 'Science worksheet', about: 'Light and shadows', dueDate: '2027-02-11' }]
    render(<StudentRecord student={student} data={{ ...data('parent'), homework }} page={null} actions={[]} canEdit={false} />)
    expect(screen.getByText('Science worksheet')).toBeInTheDocument()
    expect(screen.getByText('Light and shadows')).toBeInTheDocument()
  })

  it('says Coming up and this term did not load, never that nothing is ahead', () => {
    render(<StudentRecord student={student} data={{ ...data('teacher'), comingFailed: true, periodsFailed: true }} page={null} actions={[]} canEdit={false} />)
    expect(screen.getByText('studentRecord.comingUp')).toBeInTheDocument()
    expect(screen.getAllByText('studentRecord.loadFailed')).toHaveLength(2)
  })

  it('offers Remind to the accountant on a record that owes, and not to a teacher', () => {
    const owes = (persona: StudentRecordData['persona']) =>
      render(<StudentRecord student={student} data={{ ...data(persona), money: { owing: 4500, bills: [] } as never }} page={null} actions={[]} canEdit={false} />)
    owes('teacher')
    expect(screen.queryByText('studentRecord.remind')).not.toBeInTheDocument()
    cleanup()
    owes('accountant')
    fireEvent.click(screen.getByText('studentRecord.remind'))
    expect(sendReminder).toHaveBeenCalledWith(['s-1'], expect.anything())
  })

  // Money pages belong to other parts of the app: this router would look for them under /academics.
  it('opens the counter and the family fees page outside Academics', () => {
    const owes = (persona: StudentRecordData['persona']) =>
      render(<StudentRecord student={student} data={{ ...data(persona), money: { owing: 4500, bills: [] } as never }} page={null} actions={[]} canEdit={false} />)
    counter.takes = true
    owes('accountant')
    fireEvent.click(screen.getByText('studentRecord.take'))
    expect(navigateApp).toHaveBeenLastCalledWith('/finance/counter?studentId=s-1')
    cleanup()
    counter.takes = false
    owes('parent')
    fireEvent.click(screen.getByText('studentRecord.pay'))
    expect(navigateApp).toHaveBeenLastCalledWith('/parent-portal/fees')
  })

  it('says grades are loading, never that none are published, until they are read', () => {
    render(<StudentRecord student={student} data={{ ...data('teacher'), cardsPending: true }} page={null} actions={[]} canEdit={false} />)
    expect(screen.getByText('studentRecord.loading')).toBeInTheDocument()
    expect(screen.queryByText('studentRecord.gradesNone')).not.toBeInTheDocument()
  })

  // The shell follows this link, so it carries the module's path.
  it('goes back to the Students list from a record', () => {
    show('teacher', null)
    expect(dock.back).toMatchObject({ href: '/academics/students' })
  })

  it('opens a record that has no grade, and says it is not known', () => {
    show('teacher', null, { ...(student as object), currentGradeLevel: undefined } as never)
    expect(screen.getByText(/school\.grade\.unknown/)).toBeInTheDocument()
  })

  it('gives a teacher no fees row and says who reads health', () => {
    show('teacher', null)
    expect(screen.queryByText('studentRecord.fees')).not.toBeInTheDocument()
    expect(screen.getByText('studentRecord.healthClosed')).toBeInTheDocument()
  })

  it('falls back to the record for a page the reader may not open', () => {
    show('teacher', 'fees')
    expect(screen.queryByRole('heading', { level: 1, name: 'studentRecord.fees' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: /Maya Carter/ })).toBeInTheDocument()
  })

  it('says a withheld health record is not shown, never that nothing is recorded', () => {
    show('nurse', 'health', { ...(student as object), withheldFields: ['medicalInfo'] } as never)
    expect(screen.getByText('studentRecord.notShown')).toBeInTheDocument()
    expect(screen.queryByText('studentRecord.nothingRecorded')).not.toBeInTheDocument()
  })

  it('keeps plans and notes from a reader without health, and attendance from the accountant', () => {
    show('counselor', 'details')
    expect(screen.queryByText('programs.iep')).not.toBeInTheDocument()
    show('accountant', 'attendance')
    expect(screen.queryByRole('heading', { level: 1, name: 'studentRecord.attendance' })).not.toBeInTheDocument()
  })

  it('says withheld plans and demographics are not shown, never No', () => {
    show('principal', 'details', { ...(student as object), withheldFields: ['medicalInfo', 'specialPrograms', 'accommodations', 'demographics'] } as never)
    expect(screen.getAllByText('studentRecord.notShown')).toHaveLength(7)
    expect(screen.queryByText('yesNo.no')).not.toBeInTheDocument()
  })

  it('gives the student no Call, no history and no staff line', () => {
    show('student', null)
    expect(screen.queryByText('studentRecord.call')).not.toBeInTheDocument()
    expect(screen.queryByText('studentRecord.whatChanged')).not.toBeInTheDocument()
    expect(screen.getByText('studentRecord.health')).toBeInTheDocument()
  })

  it('tells a family nothing of which adult must not be contacted', () => {
    for (const reader of ['parent', 'student'] as const) {
      const { unmount } = show(reader, 'family')
      expect(screen.getByText('Dale Carter')).toBeInTheDocument()
      expect(screen.queryByText(/contactRestricted/)).not.toBeInTheDocument()
      unmount()
    }
    show('principal', 'family')
    expect(screen.getByText(/contactRestricted/)).toBeInTheDocument()
  })

  it('offers no number or Call for a guardian marked no contact on a sibling’s record', () => {
    reads.guardians = [{ firstName: 'Sarah', lastName: 'Carter', phone: '555-0100', contactRestricted: true }]
    show('principal', 'family')
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    cleanup()
    const { container } = show('principal', null)
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    reads.guardians = []
  })

  it('offers no number or Call until the brothers’ and sisters’ records are in', () => {
    reads.in = false
    show('principal', 'family')
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    reads.in = true
  })

  it('says to ask the office when a sibling’s record can’t be read, without claiming a mark', () => {
    reads.in = false
    reads.failed = true
    show('teacher', 'family')
    expect(screen.getByText("Sarah Carter")).toBeInTheDocument()
    expect(screen.getAllByText(/studentRecord.askOffice/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /studentRecord.call/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/555-010/)).not.toBeInTheDocument()
    cleanup()
    const { container } = show('teacher', null)
    expect(screen.getAllByText(/studentRecord.askOffice/).length).toBeGreaterThan(0)
    expect(container.querySelector('a[href^="tel:"]')).toBeNull()
    reads.in = true
    reads.failed = false
  })

  it('never tells a family which adult is restricted', () => {
    show('parent', 'family')
    expect(screen.getByText('Dale Carter')).toBeInTheDocument()
    expect(screen.queryByText(/studentRecord.contactRestricted/)).not.toBeInTheDocument()
    expect(screen.queryByText(/555-0101/)).not.toBeInTheDocument()
  })

  it('offers no Call for a guardian who must not be contacted', () => {
    show('principal', 'family')
    expect(screen.getAllByRole('button', { name: /studentRecord.call/ })).toHaveLength(1)
    expect(screen.queryByText(/555-0101/)).not.toBeInTheDocument()
  })

  it.each(['teacher', 'principal'] as const)('warns a %s before a number that is "no contact" on another record', (persona) => {
    const marked = { ...(student as { guardians: object[] }), guardians: [{ guardianId: 'g1', firstName: 'Sarah', lastName: 'Carter', relationship: 'mother', phone: '555-0100', isPrimary: true, contactRestrictedElsewhere: true }] }
    const { container } = show(persona, persona === 'teacher' ? null : 'family', { ...(student as object), ...marked } as never)
    expect(container.textContent).toContain('studentRecord.contactElsewhere')
  })

  it('offers the homeroom teacher a reason for an unexplained absence, and saves the one chosen', () => {
    const missed = term([{ date: '2027-01-20', status: 'absent' }])
    const teacher = () => render(<StudentRecord student={student} data={{ ...data('teacher'), term: missed }} page={null} actions={[]} canEdit={false} />)
    const other = teacher()
    expect(screen.queryByText('studentRecord.addReason')).not.toBeInTheDocument()
    other.unmount()
    absence.homeroom = true
    teacher()
    fireEvent.click(screen.getByRole('button', { name: 'studentRecord.addReason' }))
    fireEvent.click(screen.getByRole('radio', { name: 'studentRecord.reasons.appointment' }))
    fireEvent.click(screen.getByRole('button', { name: 'studentRecord.saveReason' }))
    expect(absence.save).toHaveBeenCalledWith(expect.objectContaining({ date: '2027-01-20', status: 'absent' }), 'appointment', expect.any(Function))
    absence.homeroom = false
  })

  it('asks the classes that marked the day when every class has a subject', () => {
    // As the server sends it: the school's absent day names no class, the class register does.
    const missed = term([{ date: '2027-01-20', status: 'absent' }], [{ date: '2027-01-20', status: 'absent', sectionId: 'reg-1' }])
    const classrooms = [
      { classroomId: 'm', name: 'Math 8', subject: 'Math' },
      { classroomId: 'e', name: 'English 8', subject: 'English' },
    ]
    show('teacher', null, { ...(student as object), classrooms } as never)
    expect(absence.asked).toEqual([])
    cleanup()
    render(<StudentRecord student={{ ...(student as object), classrooms } as never} data={{ ...data('teacher'), term: missed }} page={null} actions={[]} canEdit={false} />)
    expect(absence.asked).toEqual(['reg-1'])
  })

  it('asks on the absence row of the attendance page, and offers leaving at the foot of Details', () => {
    const missed = term([{ date: '2027-01-20', status: 'absent' }])
    absence.homeroom = true
    const attendance = render(<StudentRecord student={student} data={{ ...data('teacher'), term: missed }} page="attendance" actions={[]} canEdit={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'studentRecord.addReason' }))
    expect(screen.getByRole('radio', { name: 'studentRecord.reasons.sick' })).toBeInTheDocument()
    attendance.unmount()
    absence.homeroom = false
    const leave = vi.fn()
    render(<StudentRecord student={student} data={data('admin')} page="details" actions={[]} canEdit onLeave={leave} />)
    fireEvent.click(screen.getByRole('button', { name: 'studentRecord.isLeaving' }))
    expect(leave).toHaveBeenCalled()
  })

  it('puts conditions and allergies under Health only for a reader of health', () => {
    const ill = { ...(student as object), medicalInfo: { conditions: ['Asthma'], allergies: ['Peanut'] } } as never
    show('nurse', null, ill)
    expect(screen.getByText(/Asthma · studentRecord.allergyLine/)).toBeInTheDocument()
    cleanup()
    show('teacher', null, ill)
    expect(screen.queryByText(/Asthma/)).not.toBeInTheDocument()
  })

  it('says nothing under Health when the medical fields were left out', () => {
    show('nurse', null, { ...(student as object), withheldFields: ['medicalInfo'] } as never)
    expect(screen.queryByText('studentRecord.nothingRecorded')).not.toBeInTheDocument()
  })

  it('does not say nothing is recorded when only medications are', () => {
    show('nurse', null, { ...(student as object), medicalInfo: { conditions: [], allergies: [], medications: ['Inhaler'] } } as never)
    expect(screen.queryByText('studentRecord.nothingRecorded')).not.toBeInTheDocument()
  })

  it('counts only finished papers', () => {
    papers.items = [
      { documentId: 'a', documentType: 'other', documentTitle: 'Consent form', status: 'ready' },
      { documentId: 'b', documentType: 'other', status: 'pending' },
    ]
    show('parent', null)
    expect(screen.getByText('studentRecord.papersReady')).toBeInTheDocument()
  })

  it('links the class and says since which grade the student has been here', () => {
    const history = [
      { schoolId: 'school-1', gradeLevel: '8', enrollmentDate: '2026-08-24' },
      { schoolId: 'school-1', gradeLevel: '6', enrollmentDate: '2024-08-26' },
      { schoolId: 'other', gradeLevel: '2', enrollmentDate: '2020-08-26' },
    ]
    show('principal', null, { ...(student as object), enrollmentHistory: history, classrooms: [{ classroomId: 'c-8b', name: 'Grade 8 B', teacherName: 'Claire Greene' }] } as never)
    expect(screen.getByRole('link', { name: 'Grade 8 B' })).toHaveAttribute('href', '/academics/classrooms/c-8b')
    expect(screen.getByText(/studentRecord.hereSince/)).toBeInTheDocument()
  })
})
