/**
 * Second round: fill the test school out so it looks in use. No account is
 * created. Looks before every write, edits and deletes nothing.
 */
import { list, openSeed, stableUuid } from './seed-context.mjs'
import { PERSONAS, personaEmail } from './lib.mjs'
import { FEE_NAME, NOTE, addDays, attendanceStatus } from './seed-data.mjs'
import { GRADES, HISTORY_DAYS, SUBJECTS, events, paymentPlan, staff, termBill, wideStaffLeaves, wideStudentLeaves, wideStudents } from './seed-wide-data.mjs'

export async function seedWide({ call, bundle, today, apply = false, log = () => {} }) {
  const { report, read, readAll, write, kept, home, sid, year, yid } = await openSeed({ call, apply, log })
  const later = (what) => !apply && report.planned.push(what)

  // Staff records without logins.
  const atSchool = await readAll(`/schools/${sid}/staff`, 100)
  const staffIds = {}
  for (const s of staff()) {
    let row = atSchool.find((x) => x.staffUniqueId === s.staffUniqueId)
    if (row) kept(`staff ${s.staffUniqueId}`)
    else {
      const made = await write(`staff ${s.staffUniqueId} (${s.role})`, 'POST', '/staff', { ...s, primarySchoolId: sid, employmentType: 'full_time', hireDate: year.startDate })
      row = made?.data ?? made
    }
    if (row?.staffId) staffIds[s.staffUniqueId] = row.staffId
  }

  // Two subjects a grade. The teacher persona takes a share beside colleagues.
  const personaStaff = await readAll(`/schools/${home.schoolId}/staff`, 100)
  const me = personaStaff.find((s) => String(s.email).toLowerCase() === personaEmail('teacher', bundle.generation).toLowerCase())
  const teachers = staff().filter((s) => s.role === 'teacher').map((s) => staffIds[s.staffUniqueId])
  const courses = await readAll(`/academics/courses?schoolId=${sid}`)
  const sectionsNow = await readAll(`/academics/sections?schoolId=${sid}&academicYearId=${yid}`)
  const sections = {}
  let turn = 0
  for (const grade of GRADES) {
    for (const [code, byGrade] of SUBJECTS) {
      const sectionNumber = `SEED-W${grade}${code}`
      const primaryTeacherId = code === 'M' && (grade === '7' || grade === '8') ? me?.staffId : teachers[turn % teachers.length]
      turn++
      let row = sectionsNow.find((s) => s.sectionNumber === sectionNumber)
      if (row) kept(`section ${sectionNumber}`)
      else {
        const course = courses.find((c) => c.courseCode === byGrade[grade] && c.isActive !== false)
        if (!course || !primaryTeacherId) {
          if (!course) report.failed.push(`section ${sectionNumber}: no course ${byGrade[grade]}`)
          else later(`section ${sectionNumber}`)
          continue
        }
        const made = await write(`section ${sectionNumber}`, 'POST', '/academics/sections', { courseId: course.courseId, schoolId: sid, academicYearId: yid, sectionNumber, sectionName: `Test seed ${grade}${code}`, gradeLevel: grade, primaryTeacherId, maxEnrollment: 30 })
        row = made?.data ?? made
      }
      if (row?.sectionId) sections[`${grade}${code}`] = row
    }
  }

  // Students, their enrollment and both classes.
  const existing = await readAll(`/academics/students?schoolId=${sid}`)
  const ids = {}
  const rosters = {}
  for (const s of wideStudents()) {
    let id = existing.find((e) => e.studentNumber === s.studentNumber)?.studentId
    if (id) kept(`student ${s.studentNumber}`)
    else {
      const made = await write(`student ${s.studentNumber}`, 'POST', '/academics/students', { schoolId: sid, firstName: s.firstName, lastName: s.lastName, dateOfBirth: s.dateOfBirth, gender: s.gender, currentGradeLevel: s.grade, studentNumber: s.studentNumber, guardians: s.guardians, notes: NOTE })
      id = made?.studentId ?? made?.data?.studentId
    }
    if (!id) {
      later(`enrollment and classes for ${s.studentNumber}`)
      continue
    }
    ids[s.studentNumber] = id
    if (await read(`/academics/schools/${sid}/years/${yid}/students/${id}/enrollment`, { optional: true })) kept(`enrollment ${s.studentNumber}`)
    else await write(`enrollment ${s.studentNumber}`, 'POST', '/academics/enrollments', { studentId: id, schoolId: sid, academicYearId: yid, gradeLevel: s.grade, enrollmentType: 'new', enrollmentDate: year.startDate })
    for (const [code] of SUBJECTS) {
      const section = sections[`${s.grade}${code}`]
      if (!section) continue
      rosters[section.sectionId] ??= (await read(`/academics/sections/${section.sectionId}/students?schoolId=${sid}&limit=200`)).students ?? []
      if (rosters[section.sectionId].some((r) => r.studentId === id)) kept(`seat ${s.studentNumber} ${code}`)
      else await write(`seat ${s.studentNumber} ${code}`, 'POST', `/academics/sections/${section.sectionId}/students?schoolId=${sid}`, { studentId: id })
    }
  }

  // Months of attendance for each grade's first class, on the school's own days.
  const from = [addDays(today, -HISTORY_DAYS), year.startDate].sort().at(-1)
  const dates = list(await read(`/schools/${sid}/calendar-dates?startDate=${from}&endDate=${addDays(today, -1)}&limit=200`))
    .filter((d) => d.isInstructionalDay)
    .map((d) => d.date)
    .sort()
  for (const grade of GRADES) {
    const section = sections[`${grade}M`]
    const roster = wideStudents().filter((s) => s.grade === grade && ids[s.studentNumber])
    if (!section || !roster.length) {
      later(`attendance for grade ${grade}, ${dates.length} days`)
      continue
    }
    for (const date of dates) {
      if (list(await read(`/academics/section-attendance?sectionId=${section.sectionId}&schoolId=${sid}&date=${date}`)).length) kept(`attendance ${section.sectionNumber} ${date}`)
      else await write(`attendance ${section.sectionNumber} ${date}`, 'POST', '/academics/section-attendance/bulk', { schoolId: sid, sectionId: section.sectionId, academicYearId: yid, date, records: roster.map((s) => ({ studentId: ids[s.studentNumber], status: attendanceStatus(s.studentNumber, date, false) })) })
    }
  }

  // Money: pay most enrollment bills over past weeks, then a newer term bill.
  const fee = (await readAll(`/finance/schools/${sid}/fee-structures`, 100)).find((f) => f.name === FEE_NAME)
  if (!fee) report.failed.push('bills: run the first round before this one')
  const termIds = wideStudents().filter((s) => termBill(today, s.index)).map((s) => ids[s.studentNumber]).filter(Boolean)
  if (fee && termIds.length) await write('fee assignments', 'POST', `/finance/schools/${sid}/fee-structures/${fee.id}/assignments/bulk`, { studentIds: termIds, action: 'assign', effectiveFrom: year.startDate })
  for (const s of wideStudents()) {
    const id = ids[s.studentNumber]
    if (!id || !fee) {
      later(`bills and payments for ${s.studentNumber}`)
      continue
    }
    const invoices = list(await read(`/finance/schools/${sid}/invoices?studentId=${id}&limit=50`))
    const pay = async (invoice, share, daysAgo, gateway) => {
      const amount = Math.round((invoice?.amountDue ?? invoice?.grandTotal ?? 0) * share * 100) / 100
      if (!invoice?.id || amount <= 0 || invoice.amountPaid) return
      const key = await stableUuid(`edf-seed:${sid}:${s.studentNumber}:${invoice.id}`)
      await write(`payment ${s.studentNumber}`, 'POST', `/finance/schools/${sid}/payments/manual`, { invoiceId: invoice.id, gateway, amount, currency: 'NPR', notes: NOTE, paidDate: addDays(today, -daysAgo), idempotencyKey: key, ...(gateway === 'cash' ? {} : { referenceNumber: `${s.studentNumber}-${invoice.id.slice(0, 8)}` }) })
    }
    const plan = paymentPlan(s.index)
    for (const invoice of invoices.filter((i) => i.notes !== NOTE)) await pay(invoice, plan.share, plan.daysAgo, plan.gateway)

    const term = termBill(today, s.index)
    if (!term) continue
    let invoice = invoices.find((i) => i.notes === NOTE)
    if (invoice) kept(`term bill ${s.studentNumber}`)
    else {
      const made = await write(`term bill ${s.studentNumber}`, 'POST', `/finance/schools/${sid}/invoices`, { studentId: id, academicYear: year.name, feeStructureIds: [fee.id], dueDate: term.dueDate, issuedDate: addDays(term.dueDate, -30) < today ? addDays(term.dueDate, -30) : today, autoIssue: true, notes: NOTE }, { headers: { 'Idempotency-Key': await stableUuid(`edf-seed-bill:${sid}:${s.studentNumber}:${fee.id}`) } })
      invoice = made?.data ?? made
    }
    if (term.pay) await pay(invoice, term.pay, 2, 'cash')
  }

  // Requests, several still waiting for the principal.
  for (const leave of wideStudentLeaves(today)) {
    const id = ids[leave.studentNumber]
    const what = `student leave ${leave.studentNumber}`
    if (!id) {
      later(what)
      continue
    }
    const base = `/academics/students/${id}/leave-requests`
    let row = list(await read(`${base}?schoolId=${sid}`)).find((r) => r.reason === leave.reason)
    if (row) kept(what)
    else {
      const made = await write(what, 'POST', `${base}?schoolId=${sid}`, { fromDate: leave.fromDate, toDate: leave.toDate, category: leave.category, reason: leave.reason })
      row = made?.data ?? made
    }
    if (leave.decide && row?.leaveId && row.status === 'pending') await write(`${what} ${leave.decide}`, 'PATCH', `${base}/${row.leaveId}?schoolId=${sid}`, { action: leave.decide, version: row.version }, { as: 'principal' })
  }
  for (const { staffUniqueId, decide, ...leave } of wideStaffLeaves(today)) {
    const staffId = staffIds[staffUniqueId]
    const what = `staff leave ${staffUniqueId}`
    if (!staffId) {
      later(what)
      continue
    }
    const base = `/staff/${staffId}/leave`
    // Dates move with `today`, so one request a person is enough.
    let row = list(await read(`${base}?limit=100`)).find((r) => r.leaveType === leave.leaveType && r.reason === leave.reason)
    if (row) kept(what)
    else {
      const made = await write(what, 'POST', base, { ...leave, durationType: 'full_day' })
      row = made?.data ?? made
    }
    if (decide && row?.leaveId && row.status === 'pending') await write(`${what} ${decide}`, 'PATCH', `${base}/${row.leaveId}/${decide}`, {}, { as: 'principal' })
  }

  // Calendar entries that agree with the requests and bills above.
  for (const event of events(today)) {
    const what = `event ${event.title}`
    // The list covers at most 42 days, so ask for the entry's own day.
    const found = await read(`/schools/${sid}/calendar-events?from=${event.date}&to=${event.date}`)
    if (list(found.events ?? found).some((e) => e.title === event.title)) kept(what)
    else await write(what, 'POST', `/schools/${sid}/calendar-events`, event, { headers: { 'Idempotency-Key': await stableUuid(`edf-seed-event:${sid}:${event.title}:${event.date}`) } })
  }

  return report
}
