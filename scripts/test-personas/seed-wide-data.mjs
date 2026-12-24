/**
 * The wider, lived-in school: made-up staff, families, classes, months of
 * attendance, bills in a mix of states and requests waiting for a decision.
 * Deterministic; dates are relative to `today`.
 */
import { MARK, NOTE, addDays } from './seed-data.mjs'

const FIRST = ['Emma', 'Liam', 'Olivia', 'Mason', 'Sophia', 'Lucas', 'Harper', 'Elijah', 'Amelia', 'Logan', 'Evelyn', 'Jacob', 'Abigail', 'Jackson', 'Ella', 'Aiden', 'Scarlett', 'Carter', 'Grace', 'Wyatt']
const LAST = ['Adams', 'Baker', 'Collins', 'Dixon', 'Ellis', 'Fisher', 'Grant', 'Holland', 'Irwin', 'Jensen', 'Keller', 'Lawson', 'Morgan', 'Nolan', 'Osborne', 'Parker', 'Quinn', 'Reeves', 'Sawyer', 'Tate', 'Vaughn', 'Walsh', 'York']
export const GRADES = ['6', '7', '8', '9', '10']
export const SUBJECTS = [['M', { 6: 'NCF-MATH-G68', 7: 'NCF-MATH-G68', 8: 'NCF-MATH-G68', 9: 'NCF-MATH-G910', 10: 'NCF-MATH-G910' }], ['E', { 6: 'NCF-ENG-G68', 7: 'NCF-ENG-G68', 8: 'NCF-ENG-G68', 9: 'NCF-ENG-G910', 10: 'NCF-ENG-G910' }]]
const PER_GRADE = 12
export const HISTORY_DAYS = 90

const two = (n) => String(n).padStart(2, '0')
const mail = (key) => `success+edf-seed-${key}@simulator.amazonses.com`
const phone = (n) => `+1970555${String(100 + n).padStart(4, '0')}`

export function staff() {
  const people = [
    ['Claire', 'Donovan', 'teacher'], ['Marcus', 'Bell', 'teacher'], ['Priya', 'Shaw', 'teacher'], ['Daniel', 'Ortiz', 'teacher'],
    ['Hannah', 'Kim', 'teacher'], ['Theo', 'Marsh', 'teacher'], ['Renee', 'Alvarez', 'counselor'], ['Gavin', 'Pratt', 'nurse'],
    ['Tessa', 'Boone', 'admin_staff'], ['Victor', 'Lane', 'admin_staff'],
  ]
  return people.map(([firstName, lastSurname, role], i) => ({ staffUniqueId: `${MARK}-S${two(i + 1)}`, firstName, lastSurname, role, email: mail(`staff${i + 1}`), phone: phone(60 + i) }))
}

/** 60 students; every sixth shares a family with the one a grade above. */
export function wideStudents() {
  return GRADES.flatMap((grade, g) =>
    Array.from({ length: PER_GRADE }, (_, i) => {
      const n = g * PER_GRADE + i
      const family = i % 6 === 0 ? i : n
      const lastName = LAST[family % LAST.length]
      return {
        index: n,
        studentNumber: `${MARK}-${101 + n}`,
        firstName: FIRST[(n * 7 + g) % FIRST.length],
        lastName,
        grade,
        dateOfBirth: `${2014 - g}-${two((n % 12) + 1)}-${two((n % 27) + 1)}`,
        gender: n % 2 ? 'female' : 'male',
        guardians: [{ relationship: n % 3 ? 'mother' : 'father', firstName: 'Casey', lastName, email: mail(`fam${family}`), phone: phone(family % 100), isPrimary: true, hasPortalAccess: false, canPickup: true }],
      }
    }),
  )
}

/**
 * How the family has paid the bill enrollment raised: most in full, some part,
 * the rest late. `daysAgo` spreads receipts over past weeks.
 */
export function paymentPlan(index) {
  const slot = index % 20
  const share = slot < 12 ? 1 : slot < 16 ? 0.5 : 0
  return { share, daysAgo: 3 + ((index * 11) % 70), gateway: index % 3 === 0 ? 'bank_transfer' : 'cash' }
}

/** A newer term bill for half the school: not due yet, or just overdue. */
export function termBill(today, index) {
  if (index % 2) return undefined
  const dueDate = addDays(today, index % 10 === 0 ? -12 : 21)
  return { dueDate, pay: index % 8 === 2 ? 1 : 0 }
}

export function wideStudentLeaves(today) {
  return [
    [103, 4, 'sick', null], [111, 6, 'family', null], [120, 9, 'travel', null], [127, 2, 'family', 'approve'],
    [138, -10, 'sick', 'approve'], [146, -20, 'travel', 'reject'], [152, 0, 'sick', 'approve'], [158, 15, 'other', null],
  ].map(([n, offset, category, decide]) => ({ studentNumber: `${MARK}-${n}`, fromDate: addDays(today, offset), toDate: addDays(today, offset + (category === 'travel' ? 2 : 0)), category, reason: `${NOTE}: ${category}`, decide }))
}

export function wideStaffLeaves(today) {
  return [
    { staffUniqueId: `${MARK}-S02`, leaveType: 'sick', startDate: today, endDate: today, reason: `${NOTE}: out today`, decide: 'approve' },
    { staffUniqueId: `${MARK}-S03`, leaveType: 'personal', startDate: addDays(today, 6), endDate: addDays(today, 6), reason: `${NOTE}: waiting`, decide: null },
    { staffUniqueId: `${MARK}-S05`, leaveType: 'annual', startDate: addDays(today, 25), endDate: addDays(today, 29), reason: `${NOTE}: waiting`, decide: null },
    { staffUniqueId: `${MARK}-S09`, leaveType: 'sick', startDate: addDays(today, 2), endDate: addDays(today, 3), reason: `${NOTE}: waiting`, decide: null },
  ]
}

export function events(today) {
  const timed = (startTime, endTime) => ({ isAllDay: false, startTime, endTime })
  return [
    { kind: 'staff_meeting', title: 'Test seed: staff meeting', date: addDays(today, 3), audience: 'staff', ...timed('15:00', '16:00') },
    { kind: 'drill', title: 'Test seed: fire drill', date: addDays(today, 5), audience: 'whole_school', ...timed('10:00', '10:30') },
    { kind: 'club', title: 'Test seed: science club', date: addDays(today, 8), audience: 'whole_school', ...timed('14:00', '15:00') },
    { kind: 'deadline', title: 'Test seed: scores due', date: addDays(today, 12), audience: 'staff', isAllDay: true },
    { kind: 'fees', title: 'Test seed: term fees due', date: addDays(today, 21), audience: 'whole_school', isAllDay: true },
    { kind: 'school', title: 'Test seed: family evening', date: addDays(today, 30), audience: 'whole_school', ...timed('17:00', '19:00') },
  ]
}
