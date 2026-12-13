/**
 * Test-tenant seed runner. `api(method, path, body)` resolves to
 * `{ status, body }` and is supplied by the caller (page script or Node with a
 * persona token). Every step finds before it creates, so a re-run converges.
 * Dry run (the default) plans and counts without writing.
 */
import {
  BANDS, FEES, HOMEROOMS, NEW_COURSES, PERSONA_TEACHER_COURSE, SECTION_CAPACITY, SEED_SCHOOL_CODE, SEED_TAG,
  ATTENDANCE_DAYS, BILL_MONTHS, RETIRE_SCHOOL_NAME_PREFIXES, EXAMS, attendanceStatus, examScore, hash, stableUuid, bandOf, seedCount, birthYearFor, fakeEmail, fakePerson, fakePhone, homeroomStudents, planSlot,
} from './spec.mjs'

export const TEST_TENANT_NAME = 'dev-pabson-primary'
/** sha256 of `edforge-test-tenant:<id>` (same pin as scripts/test-personas): the raw id is never committed. */
export const TEST_TENANT_ID_SHA256 = 'b777e84d274d23de9281603cef456df96ef77776dfccf41582ee3e514c67a407'
const DAYS = [0, 1, 2, 3, 4, 5]

export class SeedRefused extends Error {}

export async function tenantIdHash(tenantId) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`edforge-test-tenant:${tenantId}`))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

const list = (b) => (Array.isArray(b) ? b : (b?.items ?? b?.data ?? b?.users ?? b?.students ?? b?.staff ?? b?.sections ?? []))

export function createSeed({ api, dryRun = true, log = () => {}, allowedHash = TEST_TENANT_ID_SHA256 }) {
  const stats = {}
  const bump = (k, n = 1) => { stats[k] = (stats[k] ?? 0) + n }
  const ok = async (method, path, body, headers) => {
    const r = await api(method, path, body, headers)
    if (r.status >= 300) {
      const msg = r.body?.message ?? r.body?.errorCode ?? ''
      const detail = JSON.stringify(r.body?.details?.validationErrors ?? '')
      throw new Error(`${method} ${path.split('?')[0]} -> ${r.status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)} ${detail}`.slice(0, 600))
    }
    return r.body
  }
  const write = async (kind, method, path, body, { allowConflict = false, headers } = {}) => {
    bump(`${dryRun ? 'plan' : 'wrote'}:${kind}`)
    if (dryRun) return { dryRun: true }
    if (allowConflict) {
      const r = await api(method, path, body, headers)
      if (r.status === 409) { bump(`exists:${kind}`); return r.body }
      if (r.status >= 300) throw new Error(`${method} ${path.split('?')[0]} -> ${r.status} ${r.body?.message ?? ''}`)
      return r.body
    }
    return ok(method, path, body, headers)
  }
  async function getAll(path) {
    const out = []
    const seen = new Set()
    let cursor
    for (let i = 0; i < 50; i++) {
      const sep = path.includes('?') ? '&' : '?'
      const b = await ok('GET', cursor ? `${path}${sep}cursor=${encodeURIComponent(cursor)}` : path)
      const page = list(b)
      const fresh = page.filter((x) => { const k = JSON.stringify(x); if (seen.has(k)) return false; seen.add(k); return true })
      out.push(...fresh)
      const lek = b?.lastEvaluatedKey
      const next = b?.nextCursor ?? (typeof lek === 'string' ? lek : lek ? JSON.stringify(lek) : undefined)
      if (!next || next === cursor || !fresh.length || b?.hasMore === false) break
      cursor = next
    }
    return out
  }

  const ctx = {}

  /** Refuses unless the signed-in tenant is the test tenant (by id hash and by name). */
  async function guard() {
    const me = await ok('GET', '/users/me')
    if ((await tenantIdHash(me.tenantId ?? '')) !== allowedHash) throw new SeedRefused('Refused: not the test tenant')
    if (me.tenantName && me.tenantName !== TEST_TENANT_NAME) throw new SeedRefused('Refused: tenant name is not the test tenant')
    const school = (await getAll('/schools')).find((s) => s.schoolCode === SEED_SCHOOL_CODE)
    if (!school) throw new SeedRefused(`Refused: no school ${SEED_SCHOOL_CODE} on the test tenant`)
    const years = await getAll(`/schools/${school.schoolId}/academic-years`)
    const year = years.find((y) => y.isCurrent) ?? years[0]
    Object.assign(ctx, { me, school, schoolId: school.schoolId, year, yearId: year.yearId })
    log(`guard ok: test tenant, school ${SEED_SCHOOL_CODE}, year ${year.name}`)
  }

  async function load() {
    const { schoolId, yearId } = ctx
    ctx.periods = await getAll(`/schools/${schoolId}/class-periods`)
    ctx.rooms = await getAll(`/schools/${schoolId}/locations`)
    ctx.courses = await getAll(`/academics/courses?schoolId=${schoolId}`)
    ctx.sections = await getAll(`/academics/sections?schoolId=${schoolId}&academicYearId=${yearId}&limit=200`)
    ctx.staff = await getAll(`/schools/${schoolId}/staff?limit=100`)
    ctx.students = await getAll(`/academics/students?schoolId=${schoolId}&limit=500`)
    ctx.terms = await getAll(`/schools/${schoolId}/academic-years/${yearId}/grading-periods`)
  }

  const shiftPeriods = (shift) => ctx.periods
    .filter((p) => p.periodSet === shift && p.periodType === 'instructional')
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((p) => p.periodId)

  async function rooms() {
    for (const room of Object.values(HOMEROOMS).flat()) {
      if (ctx.rooms.some((r) => r.roomNumber === room)) continue
      const created = await write('room', 'POST', `/schools/${ctx.schoolId}/locations`, { roomNumber: room, capacity: SECTION_CAPACITY, locationType: 'classroom', buildingName: 'Main Block' })
      ctx.rooms.push({ ...created, roomNumber: room })
    }
  }

  async function courses() {
    for (const band of BANDS) {
      for (const code of band.courses) {
        const c = ctx.courses.find((x) => x.courseCode === code)
        if (!c) {
          const spec = NEW_COURSES[code]
          if (!spec) throw new Error(`course ${code} is missing and has no definition`)
          const created = await write('course', 'POST', '/academics/courses', {
            schoolId: ctx.schoolId, courseCode: code, ...spec, courseType: 'required', typicalDuration: 'year', curriculumRef: 'CDC_NCF_2076', gradeLevels: band.grades, credits: 1,
          })
          ctx.courses.push({ ...created, courseCode: code, courseName: spec.courseName, gradeLevels: band.grades })
          continue
        }
        const missing = band.grades.filter((g) => !(c.gradeLevels ?? []).includes(g))
        if (missing.length) {
          await write('course-grades', 'PATCH', `/academics/courses/${c.courseId}?schoolId=${ctx.schoolId}`, { gradeLevels: [...(c.gradeLevels ?? []), ...missing] })
          c.gradeLevels = [...(c.gradeLevels ?? []), ...missing]
        }
      }
    }
  }

  async function ensureTeacher(key) {
    const uid = `${SEED_TAG}-T-${key}`
    const found = ctx.staff.find((s) => s.staffUniqueId === uid)
    if (found) return found.staffId
    const p = fakePerson(uid)
    const created = await write('teacher', 'POST', '/staff', {
      staffUniqueId: uid, firstName: p.firstName, lastSurname: p.lastName, gender: p.gender, primarySchoolId: ctx.schoolId,
      role: 'teacher', employmentType: 'full_time', hireDate: ctx.year.startDate, email: fakeEmail(uid), phone: fakePhone(uid), nationality: 'NPL',
    })
    const staffId = created.staffId ?? `planned:${uid}`
    ctx.staff.push({ staffId, staffUniqueId: uid, firstName: p.firstName, lastSurname: p.lastName })
    return staffId
  }

  async function sections() {
    // Persona logins are re-created in generations; the newest live Agent Teacher owns the persona's classes.
    const agentTeachers = ctx.staff
      .filter((s) => s.firstName === 'Agent' && s.lastSurname === 'Teacher')
      .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
    const live = agentTeachers.filter((s) => !['terminated', 'inactive', 'resigned'].includes(s.employmentStatus ?? s.status))
    const personaTeacher = (live.length ? live : agentTeachers).at(-1)?.staffId
    const retired = new Set(agentTeachers.map((s) => s.staffId).filter((id) => id !== personaTeacher))
    for (const sec of ctx.sections) {
      if (!personaTeacher || !retired.has(sec.primaryTeacherId)) continue
      await write('section-teacher', 'PATCH', `/academics/sections/${sec.sectionId}?schoolId=${ctx.schoolId}`, { primaryTeacherId: personaTeacher })
      sec.primaryTeacherId = personaTeacher
    }
    const busy = new Map()
    for (const s of ctx.sections) {
      const t = s.primaryTeacherId
      if (!busy.has(t)) busy.set(t, new Set())
      for (const m of s.meetings ?? []) busy.get(t).add(m.classPeriodId)
    }
    for (const [grade, roomsOfGrade] of Object.entries(HOMEROOMS)) {
      const band = bandOf(grade)
      const periods = shiftPeriods(band.shift)
      for (const room of roomsOfGrade) {
        const mine = ctx.sections.filter((s) => s.sectionNumber === room)
        const roomBusy = new Set(mine.flatMap((s) => (s.meetings ?? []).map((m) => m.classPeriodId)))
        const roomId = ctx.rooms.find((r) => r.roomNumber === room)?.locationId
        for (const code of band.courses) {
          const course = ctx.courses.find((c) => c.courseCode === code)
          if (mine.some((s) => s.courseCode === code)) continue
          const teachersOfCourse = [...new Set(ctx.sections.filter((s) => s.courseCode === code).map((s) => s.primaryTeacherId))]
          const candidates = code === PERSONA_TEACHER_COURSE && personaTeacher ? [personaTeacher, ...teachersOfCourse] : teachersOfCourse
          const slot = planSlot({ periods, roomBusy, candidates, busy })
          if (!slot) throw new Error(`no free period for ${room} ${code}`)
          let teacher = slot.teacher
          for (let n = 1; !teacher; n++) {
            const id = await ensureTeacher(`${band.id}-${code}-${n}`)
            if (!(busy.get(id) ?? new Set()).has(slot.period)) teacher = id
          }
          if (!busy.has(teacher)) busy.set(teacher, new Set())
          busy.get(teacher).add(slot.period)
          roomBusy.add(slot.period)
          const body = {
            courseId: course?.courseId, schoolId: ctx.schoolId, academicYearId: ctx.yearId, sectionNumber: room,
            primaryTeacherId: teacher, maxEnrollment: SECTION_CAPACITY, ...(roomId ? { roomId } : {}),
            meetings: DAYS.map((d) => ({ dayOfWeek: d, classPeriodId: slot.period })),
          }
          const created = await write('section', 'POST', '/academics/sections', body)
          const sec = { ...body, ...created, courseCode: code, sectionNumber: room }
          ctx.sections.push(sec)
          mine.push(sec)
        }
      }
    }
  }

  async function students() {
    const startYear = Number(ctx.year.startDate.slice(0, 4))
    const yearEnrolled = new Set((await getAll(`/academics/schools/${ctx.schoolId}/years/${ctx.yearId}/enrollments?limit=200`)).map((e) => e.studentId))
    for (const [grade, roomsOfGrade] of Object.entries(HOMEROOMS)) {
      for (const room of roomsOfGrade) {
        const roomSections = ctx.sections.filter((s) => s.sectionNumber === room)
        const plan = homeroomStudents(grade, room, seedCount(room), birthYearFor(grade, startYear))
        const ids = []
        for (const st of plan) {
          let s = ctx.students.find((x) => x.studentNumber === st.studentNumber)
          if (!s) {
            const created = await write('student', 'POST', '/academics/students', { ...st, schoolId: ctx.schoolId, enrollmentDate: ctx.year.startDate })
            s = { ...st, ...created }
            ctx.students.push(s)
          }
          if (!s.studentId) continue
          ids.push(s.studentId)
          if (!yearEnrolled.has(s.studentId)) {
            await write('year-enrollment', 'POST', '/academics/enrollments', {
              studentId: s.studentId, schoolId: ctx.schoolId, academicYearId: ctx.yearId, gradeLevel: String(grade), enrollmentType: 'new', enrollmentDate: ctx.year.startDate,
            }, { allowConflict: true })
            yearEnrolled.add(s.studentId)
          }
        }
        for (const sec of roomSections) {
          if (!sec.sectionId || !ids.length) { bump(dryRun ? 'plan:enroll-batch' : 'skip:enroll'); continue }
          const res = await write('enroll-batch', 'POST', `/academics/sections/${sec.sectionId}/students/batch?schoolId=${ctx.schoolId}`, { studentIds: ids.slice(0, 100) })
          for (const r of res?.results ?? []) bump(r.status === 'enrolled' ? 'enrolled' : `refused:${r.code}`)
        }
      }
    }
  }

  async function fees() {
    const existing = await getAll(`/finance/schools/${ctx.schoolId}/fee-structures`)
    for (const fee of FEES) {
      for (const band of BANDS) {
        const amount = fee.byBand[band.id]
        if (!amount) continue
        const name = `${fee.name} (${band.grades[0]}–${band.grades[band.grades.length - 1]})`
        if (existing.some((f) => f.name === name)) continue
        await write('fee-structure', 'POST', `/finance/schools/${ctx.schoolId}/fee-structures`, {
          name, academicYear: ctx.year.name, academicYearId: ctx.yearId, feeType: fee.feeType, amount,
          frequency: fee.frequency, gradeLevels: band.grades, assignmentMode: 'grade', effectiveFrom: ctx.year.startDate,
        })
      }
    }
  }

  /** The first-period section of each homeroom: its roll call is the day's attendance. */
  function anchorSections() {
    const start = (s) => ctx.periods.find((p) => p.periodId === s.meetings?.[0]?.classPeriodId)?.startTime ?? '99'
    return Object.values(HOMEROOMS).flat().map((room) => ctx.sections
      .filter((s) => s.sectionNumber === room && s.sectionId)
      .sort((a, b) => start(a).localeCompare(start(b)))[0]).filter(Boolean)
  }

  async function attendance({ today = new Date().toISOString().slice(0, 10) } = {}) {
    const end = today < ctx.year.endDate ? today : ctx.year.endDate
    const from = new Date(`${end}T00:00:00Z`)
    from.setUTCDate(from.getUTCDate() - 45)
    const fromIso = from.toISOString().slice(0, 10)
    const closed = new Set((await getAll(`/schools/${ctx.schoolId}/calendar-dates?startDate=${fromIso}&endDate=${end}`))
      .filter((d) => d.isInstructionalDay === false).map((d) => d.date))
    const days = []
    for (const d = new Date(`${end}T00:00:00Z`); days.length < ATTENDANCE_DAYS && d > from; d.setUTCDate(d.getUTCDate() - 1)) {
      const iso = d.toISOString().slice(0, 10)
      if (iso > end || d.getUTCDay() === 6 || closed.has(iso)) continue
      days.push(iso)
    }
    // Marks go only to students on the classroom's roster that day, so a fresh
    // seed gets today's roll call and history grows with each daily re-run.
    for (const sec of anchorSections()) {
      for (const date of days) {
        const roster = await ok('GET', `/academics/sections/${sec.sectionId}/students?schoolId=${ctx.schoolId}&date=${date}`)
        const ids = (roster?.students ?? []).map((x) => x.studentId)
        if (!ids.length) { bump('skip:roll-call-no-roster'); continue }
        const have = await ok('GET', `/academics/section-attendance?sectionId=${sec.sectionId}&schoolId=${ctx.schoolId}&date=${date}`)
        if (list(have).length) { bump('exists:roll-call'); continue }
        await write('roll-call', 'POST', '/academics/section-attendance/bulk', {
          sectionId: sec.sectionId, date, schoolId: ctx.schoolId, academicYearId: ctx.yearId,
          records: ids.map((studentId) => ({ studentId, status: attendanceStatus(studentId, date) })),
        })
      }
    }
  }

  async function exams() {
    const existing = await getAll(`/academics/exams?schoolId=${ctx.schoolId}&academicYearId=${ctx.yearId}`)
    const enrollments = await getAll(`/academics/schools/${ctx.schoolId}/years/${ctx.yearId}/enrollments?limit=200`)
    const grades = Object.keys(HOMEROOMS)
    const codes = BANDS.flatMap((b) => b.courses)
    for (const spec of EXAMS) {
      const term = ctx.terms.find((t) => t.sequence === spec.termSequence)
      let exam = existing.find((e) => e.examName === spec.examName)
      if (!exam) {
        exam = await write('exam', 'POST', '/academics/exams', {
          examName: spec.examName, schoolId: ctx.schoolId, academicYearId: ctx.yearId, termId: term.termId,
          examType: 'terminal', gradeLevels: grades, startDate: term.examStartDate ?? term.startDate, endDate: term.examEndDate ?? term.endDate,
        })
        if (dryRun) continue
      }
      const q = `?schoolId=${ctx.schoolId}`
      const ecs = await getAll(`/academics/exams/${exam.examId}/courses${q}`)
      for (const code of codes) {
        const course = ctx.courses.find((c) => c.courseCode === code)
        if (!course || ecs.some((e) => e.courseId === course.courseId)) continue
        const ec = await write('exam-course', 'POST', `/academics/exams/${exam.examId}/courses${q}`, { schoolId: ctx.schoolId, courseId: course.courseId, maxMarks: 100, passingMarks: 35 })
        ecs.push({ ...ec, courseId: course.courseId })
      }
      for (const target of ['scheduled', 'in_progress']) {
        const order = ['draft', 'scheduled', 'in_progress', 'closed', 'published']
        if (order.indexOf(exam.status ?? 'draft') >= order.indexOf(target)) continue
        await write('exam-status', 'PATCH', `/academics/exams/${exam.examId}/status${q}`, { targetStatus: target })
        exam.status = target
      }
      const scored = new Set((await getAll(`/academics/exams/${exam.examId}/scores${q}&limit=500`)).map((x) => `${x.examCourseId}#${x.enrollmentId}`))
      for (const ec of ecs) {
        const course = ctx.courses.find((c) => c.courseId === ec.courseId)
        const rows = enrollments
          .filter((e) => (course?.gradeLevels ?? []).includes(e.gradeLevel) && !scored.has(`${ec.examCourseId}#${e.enrollmentId}`))
          .map((e) => ({ examCourseId: ec.examCourseId, enrollmentId: e.enrollmentId, rawScore: examScore(e.studentId, course.courseCode, spec.key) }))
        for (let i = 0; i < rows.length; i += 100) {
          await write('score-batch', 'POST', `/academics/exams/${exam.examId}/scores/bulk${q}`, { correlationId: stableUuid(`${exam.examId}#${ec.examCourseId}#${i}`), scores: rows.slice(i, i + 100) })
        }
      }
      for (const target of ['closed', 'published']) {
        const order = ['draft', 'scheduled', 'in_progress', 'closed', 'published']
        if (order.indexOf(exam.status) >= order.indexOf(target)) continue
        await write('exam-status', 'PATCH', `/academics/exams/${exam.examId}/status${q}`, { targetStatus: target, ...(target === 'published' ? { acknowledgeIncompleteRemarks: true } : {}) })
        exam.status = target
      }
    }
  }

  async function invoices() {
    const base = `/finance/schools/${ctx.schoolId}/invoices`
    const structures = await getAll(`/finance/schools/${ctx.schoolId}/fee-structures`)
    for (const month of BILL_MONTHS) {
      for (const band of BANDS) {
        const ids = structures.filter((f) => f.frequency === 'monthly' && f.gradeLevels?.join() === band.grades.join()).map((f) => f.id)
        if (!ids.length) continue
        const sel = { selectionMode: 'grades', gradeLevels: band.grades, academicYear: ctx.year.name, billingPeriod: month.billingPeriod, feeStructureIds: ids }
        const q = new URLSearchParams({ ...sel, gradeLevels: band.grades.join(','), feeStructureIds: ids.join(',') })
        const preview = await ok('GET', `${base}/bulk-preview?${q}`)
        if (!preview.studentCount || preview.duplicateCount >= preview.studentCount) { bump('exists:invoice-batch'); continue }
        const job = await write('invoice-batch', 'POST', `${base}/bulk-generate?async=true`, { ...sel, dueDate: month.dueDate },
          { headers: { 'Idempotency-Key': stableUuid(`inv#${band.id}#${month.billingPeriod}`) } })
        if (job?.jobId) await waitForJob(job.jobId)
      }
    }
    const drafts = (await getAll(`${base}?limit=100&status=draft`))
      .filter((inv) => inv.status === 'draft' && BILL_MONTHS.some((m) => m.billingPeriod === inv.billingPeriod))
    for (let i = 0; i < drafts.length; i += 50) {
      const r = await write('invoice-issue', 'POST', `${base}/bulk-issue`, { invoiceIds: drafts.slice(i, i + 50).map((d) => d.id) })
      if (r?.failed) { bump('refused:invoice-issue', r.failed); log(r.errors?.slice(0, 3).join(' | ')) }
    }
  }

  async function waitForJob(jobId) {
    for (let i = 0; i < 90; i++) {
      const job = await ok('GET', `/finance/jobs/${jobId}`)
      if (job.status !== 'queued' && job.status !== 'running') {
        bump(`job:${job.status}`)
        if (job.status !== 'succeeded') log(`job ${jobId} ${job.status} ${JSON.stringify(job.error ?? job.result ?? '').slice(0, 300)}`)
        return job
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
    throw new Error(`job ${jobId} did not finish`)
  }

  async function payments() {
    const all = await getAll(`/finance/schools/${ctx.schoolId}/invoices?limit=100`)
    const gateways = ['cash', 'cash', 'esewa', 'bank_transfer', 'khalti']
    for (const inv of all) {
      const month = BILL_MONTHS.find((m) => m.billingPeriod === inv.billingPeriod)
      if (!month) continue
      if (!['issued', 'overdue', 'partially_paid'].includes(inv.status) || inv.amountPaid > 0) continue
      const due = Number(inv.amountDue ?? 0)
      if (due <= 0) continue
      const roll = hash(`${inv.id}#pay`) % 100
      if (roll >= month.paidPct) continue
      const partial = roll % 12 === 0
      const amount = partial ? Math.round(due / 2) : due
      const paid = new Date(`${month.dueDate}T00:00:00Z`)
      paid.setUTCDate(paid.getUTCDate() - 10 + (roll % 15))
      await write('payment', 'POST', `/finance/schools/${ctx.schoolId}/payments/manual`, {
        invoiceId: inv.id, gateway: gateways[roll % gateways.length], amount,
        paidDate: paid.toISOString().slice(0, 10), idempotencyKey: stableUuid(`pay#${inv.id}`),
      }, { allowConflict: true })
    }
  }

  async function retire() {
    for (const school of await getAll('/schools')) {
      if (school.schoolCode === SEED_SCHOOL_CODE || !RETIRE_SCHOOL_NAME_PREFIXES.some((p) => school.name?.startsWith(p))) continue
      if (school.status === 'inactive') { bump('exists:retired'); continue }
      await write('retire-school', 'PATCH', `/schools/${school.schoolId}/status`, { status: 'inactive' })
    }
  }

  const STEPS = { retire, rooms, courses, sections, students, fees, invoices, payments, attendance, exams }

  return {
    ctx,
    stats,
    async run(steps = Object.keys(STEPS)) {
      await guard()
      await load()
      for (const s of steps) {
        if (!STEPS[s]) throw new Error(`unknown step ${s}`)
        await STEPS[s]()
        log(`step ${s} done`)
      }
      return stats
    },
  }
}
