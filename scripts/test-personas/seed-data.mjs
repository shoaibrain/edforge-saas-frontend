/**
 * Made-up records for the test school. Everything is deterministic and every
 * date is relative to `today`, so a later run adds the same people and only the
 * newer days. Test data is marked by the `EDFT-` student number and the
 * "Test seed" names.
 */
export const MARK = 'EDFT'
export const SECTION_MARK = 'SEED'
export const FEE_NAME = 'Test seed · Tuition'
export const NOTE = 'Test data (seed)'

const iso = (d) => d.toISOString().slice(0, 10)
export function addDays(today, n) {
  const d = new Date(`${today}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}

/** The school works Sunday to Friday. Newest last, `today` excluded. */
export function schoolDaysBefore(today, count) {
  const days = []
  for (let n = -1; days.length < count; n--) {
    const day = addDays(today, n)
    if (new Date(`${day}T12:00:00Z`).getUTCDay() !== 6) days.unshift(day)
  }
  return days
}

const mail = (key) => `success+edf-seed-${key}@simulator.amazonses.com`
const phone = (n) => `+1970555${String(100 + n).padStart(4, '0')}`

function guardian(key, n, firstName, lastName, extra = {}) {
  return { relationship: 'mother', firstName, lastName, email: mail(key), phone: phone(n), isPrimary: true, hasPortalAccess: false, canPickup: true, ...extra }
}

/**
 * `case` names the edge the record exists for; `section` is which of the two
 * test sections it sits in ('own' is the teacher persona's).
 */
export function students() {
  const s = (n, firstName, lastName, grade, dob, rest = {}) => ({
    studentNumber: `${MARK}-${String(n).padStart(2, '0')}`,
    firstName,
    lastName,
    grade,
    dateOfBirth: dob,
    gender: n % 2 ? 'female' : 'male',
    section: grade === '6' ? 'own' : 'other',
    guardians: [guardian(`g${n}`, n, 'Jordan', lastName)],
    ...rest,
  })
  const sibling = guardian('parent-home', 1, 'Agent', 'Parent')
  return [
    s(1, 'Maya', 'Ellison', '6', '2014-05-11', { case: 'parent of two: first child', parentChild: true, guardians: [sibling] }),
    s(2, 'Noah', 'Ellison', '9', '2011-09-02', { case: 'parent of two: second child', parentChild: true, guardians: [sibling] }),
    s(3, 'Ava', 'Brooks', '6', '2014-02-20', {
      case: 'restricted guardian',
      guardians: [
        guardian('g3', 3, 'Dana', 'Brooks'),
        guardian('g3b', 23, 'Riley', 'Brooks', { relationship: 'father', isPrimary: false, contactRestricted: true, canPickup: false }),
      ],
    }),
    s(4, 'Liam', 'Carter', '6', '2014-07-07', { case: 'possible duplicate (kept)' }),
    s(5, 'Liam', 'Carter', '6', '2014-07-07', { case: 'possible duplicate (copy)' }),
    s(6, 'Zoe', 'Nguyen', '6', '2014-11-30', { case: 'health alert', medicalInfo: { allergies: ['Peanuts'], notes: NOTE } }),
    s(7, 'Eli', 'Ramirez', '6', '2014-01-15', { case: 'absent five school days running' }),
    s(8, 'Nora', 'Hayes', '6', '2014-03-09', { case: 'left the school', leaves: true }),
    s(9, 'Owen', 'Price', '9', '2011-04-18', { case: 'bill fully paid', bill: 'paid' }),
    s(10, 'Isla', 'Foster', '9', '2011-08-25', { case: 'bill part paid', bill: 'part' }),
    s(11, 'Caleb', 'Ward', '9', '2011-12-03', { case: 'bill late', bill: 'late' }),
    s(12, 'Lucy', 'Bennett', '9', '2011-06-14', { case: 'bill not due yet', bill: 'open' }),
    s(13, 'Miles', 'Turner', '9', '2011-10-21', { case: 'no guardian phone', guardians: [{ ...guardian('g13', 13, 'Jordan', 'Turner'), phone: undefined }] }),
    s(14, 'Ruby', 'Sutton', '6', '2014-09-27', { case: 'ordinary record with leave requests' }),
  ]
}

/** A function of the student and the date, so a later run agrees with this one. */
export function attendanceStatus(studentNumber, date, recent) {
  if (studentNumber === `${MARK}-07` && recent) return 'absent'
  const n = Number(studentNumber.slice(-2))
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86_400_000)
  if ((n + day) % 11 === 0) return 'absent'
  if ((n * 3 + day) % 13 === 0) return 'tardy'
  return 'present'
}

export function studentLeaves(today) {
  return [
    { studentNumber: `${MARK}-14`, fromDate: addDays(today, 7), toDate: addDays(today, 8), category: 'family', reason: `${NOTE}: waiting`, decide: null },
    { studentNumber: `${MARK}-06`, fromDate: addDays(today, 3), toDate: addDays(today, 3), category: 'sick', reason: `${NOTE}: approved`, decide: 'approve' },
    { studentNumber: `${MARK}-03`, fromDate: addDays(today, 14), toDate: addDays(today, 18), category: 'travel', reason: `${NOTE}: rejected`, decide: 'reject' },
  ]
}

export function staffLeaves(today) {
  return [
    { leaveType: 'sick', startDate: addDays(today, 10), endDate: addDays(today, 10), reason: `${NOTE}: waiting`, decide: null },
    { leaveType: 'personal', startDate: addDays(today, 20), endDate: addDays(today, 21), reason: `${NOTE}: approved`, decide: 'approve' },
    { leaveType: 'annual', startDate: addDays(today, 40), endDate: addDays(today, 44), reason: `${NOTE}: rejected`, decide: 'reject' },
  ]
}

export const BILLS = Object.freeze({ paid: { dueIn: 10, pay: 1 }, part: { dueIn: 10, pay: 0.4 }, late: { dueIn: -30, pay: 0 }, open: { dueIn: 30, pay: 0 } })
export const FEE_AMOUNT = 5000
