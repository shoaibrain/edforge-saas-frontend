/**
 * Put the persona roles and the made-up records on one test school, through the
 * normal API. Safe to run again: every step looks first, and nothing is edited
 * or deleted except the records this seed made (the one who leaves).
 *
 * `call(persona, method, path, body)` returns `{ status, body }`.
 */
import { BILLS, FEE_AMOUNT, FEE_NAME, NOTE, SECTION_MARK, addDays, attendanceStatus, schoolDaysBefore, staffLeaves, studentLeaves, students } from './seed-data.mjs'
import { PERSONAS, personaEmail } from './lib.mjs'
import { list, openSeed, stableUuid } from './seed-context.mjs'

const STAFF_ASSIGNMENT = { teacher: 'teacher', principal: 'principal', 'vice-principal': 'vice_principal', counselor: 'counselor', nurse: 'nurse', staff: 'admin_staff', accountant: 'admin_staff' }

export async function seed({ call, bundle, today, apply = false, log = () => {} }) {
  const { report, read, readAll, write, kept, home, sid, year, yid } = await openSeed({ call, apply, log })

  // Persona accounts, their school roles and staff assignments.
  const users = {}
  for (const [persona, spec] of Object.entries(PERSONAS)) {
    // No student record here is linked to the student persona, so it gets no role.
    if (persona === 'admin' || persona === 'student') continue
    const email = personaEmail(persona, bundle.generation).toLowerCase()
    const user = list(await read(`/users?search=${encodeURIComponent(email)}&limit=20`)).find((u) => String(u.email).toLowerCase() === email)
    if (!user) {
      report.failed.push(`${persona}: no account (run provision.mjs first)`)
      continue
    }
    users[persona] = user
    const rows = list((await read(`/users/${user.userId}/roles`)).schoolRoles)
    if (rows.some((r) => r.schoolId === sid && r.isActive !== false)) kept(`${persona}: role`)
    else await write(`${persona}: role`, 'POST', `/users/${user.userId}/roles`, { schoolId: sid, role: spec.schoolRole })
  }

  const homeStaff = await readAll(`/schools/${home.schoolId}/staff`, 100)
  const seedStaff = await readAll(`/schools/${sid}/staff`, 100)
  const staffOf = (persona) => homeStaff.find((s) => String(s.email).toLowerCase() === personaEmail(persona, bundle.generation).toLowerCase())
  for (const [persona, role] of Object.entries(STAFF_ASSIGNMENT)) {
    const member = staffOf(persona)
    if (!member) continue
    if (seedStaff.some((s) => s.staffId === member.staffId)) kept(`${persona}: staff assignment`)
    else await write(`${persona}: staff assignment`, 'POST', `/staff/${member.staffId}/assignments`, { schoolId: sid, role, isPrimary: false, beginDate: year.startDate })
  }

  // Two sections: the teacher persona's own, and a colleague's.
  const courses = await readAll(`/academics/courses?schoolId=${sid}`)
  const sectionsNow = await readAll(`/academics/sections?schoolId=${sid}&academicYearId=${yid}`)
  const teacher = staffOf('teacher')
  const colleague = seedStaff.find((s) => s.role === 'teacher' && s.staffId !== teacher?.staffId && !s.terminationDate && (s.employmentStatus ?? 'active') === 'active' && !String(s.email).includes('edf-agent'))
  const sections = {}
  for (const [key, grade, staff] of [['own', '6', teacher], ['other', '9', colleague]]) {
    const sectionNumber = `${SECTION_MARK}-${grade}`
    const found = sectionsNow.find((s) => s.sectionNumber === sectionNumber)
    if (found) {
      sections[key] = found
      kept(`section ${sectionNumber}`)
      continue
    }
    const course = courses.find((c) => (c.gradeLevels ?? []).map((g) => String(Number(g))).includes(grade) && c.isActive !== false)
    if (!course || !staff) {
      report.failed.push(`section ${sectionNumber}: no ${course ? 'teacher' : `grade ${grade} course`}`)
      continue
    }
    const made = await write(`section ${sectionNumber}`, 'POST', '/academics/sections', {
      courseId: course.courseId,
      schoolId: sid,
      academicYearId: yid,
      sectionNumber,
      sectionName: `Test seed ${grade}`,
      gradeLevel: grade,
      primaryTeacherId: staff.staffId,
      maxEnrollment: 30,
    })
    if (made) sections[key] = made.data ?? made
  }

  // Students, their year enrollment and section.
  const existing = await readAll(`/academics/students?schoolId=${sid}`)
  const ids = {}
  const seated = {}
  for (const s of students()) {
    let id = existing.find((e) => e.studentNumber === s.studentNumber)?.studentId
    if (id) kept(`student ${s.studentNumber}`)
    else {
      const made = await write(`student ${s.studentNumber} (${s.case})`, 'POST', '/academics/students', {
        schoolId: sid,
        firstName: s.firstName,
        lastName: s.lastName,
        dateOfBirth: s.dateOfBirth,
        gender: s.gender,
        currentGradeLevel: s.grade,
        studentNumber: s.studentNumber,
        guardians: s.guardians,
        medicalInfo: s.medicalInfo,
        notes: NOTE,
      })
      id = made?.studentId ?? made?.data?.studentId
    }
    if (!id) {
      if (!apply) report.planned.push(`enrollment and section for ${s.studentNumber}`)
      continue
    }
    ids[s.studentNumber] = id
    if (await read(`/academics/schools/${sid}/years/${yid}/students/${id}/enrollment`, { optional: true })) kept(`enrollment ${s.studentNumber}`)
    else await write(`enrollment ${s.studentNumber}`, 'POST', '/academics/enrollments', { studentId: id, schoolId: sid, academicYearId: yid, gradeLevel: s.grade, enrollmentType: 'new', enrollmentDate: year.startDate })
    const section = sections[s.section]
    if (!section) continue
    seated[section.sectionId] ??= (await read(`/academics/sections/${section.sectionId}/students?schoolId=${sid}&limit=200`)).students ?? []
    // A student who has left stays off the roster on a later run.
    const enrollment = s.leaves ? await read(`/academics/schools/${sid}/years/${yid}/students/${id}/enrollment`, { optional: true }) : undefined
    if (seated[section.sectionId].some((r) => r.studentId === id) || (enrollment?.data ?? enrollment)?.status === 'withdrawn') kept(`section seat ${s.studentNumber}`)
    else await write(`section seat ${s.studentNumber}`, 'POST', `/academics/sections/${section.sectionId}/students?schoolId=${sid}`, { studentId: id })
  }

  // The parent persona's two children in this school.
  if (users.parent) {
    for (const s of students().filter((x) => x.parentChild)) {
      if (!ids[s.studentNumber]) {
        if (!apply) report.planned.push(`parent link ${s.studentNumber}`)
        continue
      }
      const record = await read(`/academics/students/${ids[s.studentNumber]}?schoolId=${sid}`)
      const linked = ((record.data ?? record).guardians ?? []).some((g) => g.userId === users.parent.userId || (g.email === s.guardians[0].email && g.hasPortalAccess))
      if (linked) kept(`parent link ${s.studentNumber}`)
      else await write(`parent link ${s.studentNumber}`, 'POST', `/academics/students/${ids[s.studentNumber]}/link-guardian?schoolId=${sid}`, { userId: users.parent.userId, guardianEmail: s.guardians[0].email })
    }
  }

  // Past attendance, one call per section and day.
  const days = schoolDaysBefore(today, 15).filter((d) => d >= year.startDate)
  for (const [key, section] of Object.entries(sections)) {
    const roster = students().filter((s) => s.section === key && ids[s.studentNumber] && !s.leaves)
    for (const [i, date] of days.entries()) {
      if (!roster.length) continue
      // A day already recorded is left as it is.
      if (list(await read(`/academics/section-attendance?sectionId=${section.sectionId}&schoolId=${sid}&date=${date}`)).length) {
        kept(`attendance ${section.sectionNumber} ${date}`)
        continue
      }
      await write(`attendance ${section.sectionNumber} ${date}`, 'POST', '/academics/section-attendance/bulk', {
        schoolId: sid,
        sectionId: section.sectionId,
        academicYearId: yid,
        date,
        records: roster.map((s) => ({ studentId: ids[s.studentNumber], status: attendanceStatus(s.studentNumber, date, i >= days.length - 5) })),
      })
    }
  }

  // Student leave: waiting, approved, rejected.
  for (const leave of studentLeaves(today)) {
    const id = ids[leave.studentNumber]
    const what = `student leave ${leave.studentNumber}`
    if (!id) {
      if (!apply) report.planned.push(what)
      continue
    }
    const base = `/academics/students/${id}/leave-requests`
    let row = list(await read(`${base}?schoolId=${sid}`)).find((r) => r.reason === leave.reason)
    if (row) kept(what)
    else {
      const made = await write(what, 'POST', `${base}?schoolId=${sid}`, { fromDate: leave.fromDate, toDate: leave.toDate, category: leave.category, reason: leave.reason })
      row = made?.data ?? made
    }
    if (leave.decide && row?.leaveId && row.status === 'pending') {
      await write(`${what} ${leave.decide}`, 'PATCH', `${base}/${row.leaveId}?schoolId=${sid}`, { action: leave.decide, version: row.version }, { as: 'principal' })
    }
  }

  // The teacher's own leave: waiting, approved, rejected.
  if (teacher) {
    const base = `/staff/${teacher.staffId}/leave`
    const mine = list(await read(`${base}?limit=100`))
    for (const { decide, ...leave } of staffLeaves(today)) {
      const what = `staff leave ${leave.leaveType}`
      let row = mine.find((r) => r.reason === leave.reason)
      if (row) kept(what)
      else {
        const made = await write(what, 'POST', base, { ...leave, durationType: 'full_day' }, { as: 'teacher' })
        row = made?.data ?? made
      }
      if (decide && row?.leaveId && row.status === 'pending') {
        const body = decide === 'approve' ? {} : { rejectionReason: NOTE }
        await write(`${what} ${decide}`, 'PATCH', `${base}/${row.leaveId}/${decide}`, body, { as: 'principal' })
      }
    }
  }

  // One opt-in fee (so no other student is ever billed by it) and four bills.
  const fees = await readAll(`/finance/schools/${sid}/fee-structures`, 100)
  let fee = fees.find((f) => f.name === FEE_NAME)
  if (fee) kept('fee structure')
  else {
    const made = await write('fee structure', 'POST', `/finance/schools/${sid}/fee-structures`, {
      name: FEE_NAME,
      description: NOTE,
      academicYear: year.name,
      academicYearId: yid,
      feeType: 'tuition',
      amount: FEE_AMOUNT,
      currency: 'NPR',
      frequency: 'one_time',
      assignmentMode: 'opt_in',
      autoApplyOnEnrollment: false,
      effectiveFrom: year.startDate,
    })
    fee = made?.data ?? made
  }
  // An opt-in fee bills only the students it is assigned to. Safe to repeat.
  const billed = students().filter((x) => x.bill).map((x) => ids[x.studentNumber]).filter(Boolean)
  if (fee?.id && billed.length) {
    await write('fee assignments', 'POST', `/finance/schools/${sid}/fee-structures/${fee.id}/assignments/bulk`, { studentIds: billed, action: 'assign', effectiveFrom: year.startDate })
  } else if (!apply) report.planned.push('fee assignments')
  for (const s of students().filter((x) => x.bill)) {
    const plan = BILLS[s.bill]
    const id = ids[s.studentNumber]
    const what = `bill ${s.studentNumber} (${s.bill})`
    if (!id || !fee?.id) {
      if (!apply) report.planned.push(what)
      continue
    }
    const invoices = list(await read(`/finance/schools/${sid}/invoices?studentId=${id}&limit=50`))
    let invoice = invoices.find((i) => i.notes === NOTE || (i.lineItems ?? []).some((l) => l.feeStructureId === fee.id))
    if (invoice) kept(what)
    else {
      const due = addDays(today, plan.dueIn)
      const made = await write(what, 'POST', `/finance/schools/${sid}/invoices`, {
        studentId: id,
        academicYear: year.name,
        feeStructureIds: [fee.id],
        dueDate: due,
        issuedDate: addDays(due, -30) < today ? addDays(due, -30) : today,
        autoIssue: true,
        notes: NOTE,
      }, { headers: { 'Idempotency-Key': await stableUuid(`edf-seed-bill:${sid}:${s.studentNumber}:${fee.id}`) } })
      invoice = made?.data ?? made
    }
    // The fully paid family also settles the bills enrollment raised by itself.
    const owing = plan.pay === 1 ? [invoice, ...invoices.filter((i) => i.id !== invoice?.id)] : plan.pay && !invoice?.amountPaid ? [invoice] : []
    for (const i of owing) {
      const amount = Math.round((i?.amountDue ?? i?.grandTotal ?? 0) * plan.pay * 100) / 100
      if (!i?.id || amount <= 0) continue
      await write(`${what}: payment`, 'POST', `/finance/schools/${sid}/payments/manual`, {
        invoiceId: i.id,
        gateway: 'cash',
        amount,
        currency: 'NPR',
        notes: NOTE,
        idempotencyKey: await stableUuid(`edf-seed:${sid}:${s.studentNumber}:${i.id}`),
      })
    }
  }

  // Last, so the record has its history before it leaves.
  for (const s of students().filter((x) => x.leaves)) {
    const id = ids[s.studentNumber]
    const what = `withdraw ${s.studentNumber}`
    if (!id) {
      if (!apply) report.planned.push(what)
      continue
    }
    const enrollment = await read(`/academics/schools/${sid}/years/${yid}/students/${id}/enrollment`, { optional: true })
    if ((enrollment?.data ?? enrollment)?.status === 'withdrawn') kept(what)
    else
      await write(what, 'POST', `/academics/schools/${sid}/years/${yid}/students/${id}/withdraw`, {
        withdrawalDate: addDays(today, -2),
        reason: NOTE,
        exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#TransferredToOtherSchool',
      })
  }

  return report
}
