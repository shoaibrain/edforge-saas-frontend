#!/usr/bin/env node
/**
 * Phase A: scale the test school to 600+ students in families with siblings, add
 * a sibling discount rule, then bill every enrolled student for the year so far.
 *   node scripts/finance-audit/load-seed.mjs [--families 200] [--dry]
 * TEST tenant only (assertTestTenant). Records are tagged FIN83- and found again on re-run.
 */
import { parseFlags } from '../test-personas/node.mjs'
import { SCHOOL_CODE, TAG, client, hash, pageAll, pool, stableUuid } from './lib.mjs'
import { BILL_MONTHS, BANDS, fakeEmail, fakePerson, fakePhone } from '../test-seed/spec.mjs'

const { flags } = parseFlags(process.argv.slice(2))
const nFam = Number(flags.families ?? 200)
const api = await client('admin')
const must = async (m, p, b, h) => { const r = await api(m, p, b, h); if (r.status >= 300) throw new Error(`${m} ${p.split('?')[0]} -> ${r.status} ${JSON.stringify(r.body?.message ?? r.body?.errorCode ?? '').slice(0, 300)}`); return r.body }

const school = (await pageAll(api, '/schools')).find((s) => s.schoolCode === SCHOOL_CODE)
const schoolId = school.schoolId
const years = await pageAll(api, `/schools/${schoolId}/academic-years`)
const year = years.find((y) => y.isCurrent) ?? years[0]
const yearId = year.yearId
console.error(`school ${SCHOOL_CODE}, year ${year.name}`)
const GRADES = ['NUR', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']
const GAGE = { NUR: 3, LKG: 4, UKG: 5 }
const startYear = Number(year.startDate.slice(0, 4))

const existing = (await pageAll(api, `/academics/students?schoolId=${schoolId}`).catch(() => [])).filter((s) => String(s.studentNumber).startsWith(TAG))
const byNo = new Map(existing.map((s) => [s.studentNumber, s]))
console.error(`existing ${TAG} students: ${byNo.size}`)

// family plan: size mix 55% 1 child, 30% 2, 15% 3; siblings sit in different grades
const plan = []
for (let f = 0; f < nFam; f++) {
  const r = hash(`${TAG}fam${f}`) % 100
  const kids = r < 55 ? 1 : r < 85 ? 2 : 3
  const base = hash(`${TAG}g${f}`) % GRADES.length
  const last = fakePerson(`${TAG}-F${f}`).lastName
  const parent = fakePerson(`${TAG}-F${f}#parent`)
  const children = Array.from({ length: kids }, (_, k) => {
    const g = GRADES[Math.min(GRADES.length - 1, Math.max(0, base - k * (1 + (hash(`${TAG}${f}${k}`) % 3))))]
    const no = `${TAG}-${String(f).padStart(3, '0')}-${k + 1}`
    const p = fakePerson(no)
    return { no, grade: g, p }
  })
  plan.push({ f, last, parent, children })
}
console.error(`plan: ${plan.length} families, ${plan.reduce((s, x) => s + x.children.length, 0)} students`)
if (flags.dry) process.exit(0)

const enrolled = new Set((await pageAll(api, `/academics/schools/${schoolId}/years/${yearId}/enrollments`, 200)).map((e) => e.studentId))
const families = await pageAll(api, `/academics/schools/${schoolId}/families`)
const famByName = new Map(families.map((f) => [f.name, f]))
let made = 0
await pool(plan, 6, async ({ f, last, parent, children }) => {
  const ids = []
  for (const c of children) {
    let s = byNo.get(c.no)
    if (!s) {
      const month = 1 + (hash(`${c.no}m`) % 12), day = 1 + (hash(`${c.no}d`) % 28)
      s = await must('POST', '/academics/students', {
        studentNumber: c.no, firstName: c.p.firstName, lastName: last, gender: c.p.gender, currentGradeLevel: c.grade,
        dateOfBirth: `${startYear - (GAGE[c.grade] ?? Number(c.grade) + 5)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        schoolId, enrollmentDate: year.startDate,
        guardians: [{ relationship: parent.gender === 'female' ? 'mother' : 'father', firstName: parent.firstName, lastName: last, phone: fakePhone(`${TAG}F${f}`), email: fakeEmail(`${TAG}F${f}`), isPrimary: true }],
      })
      made++
    }
    const sid = s.studentId ?? s.id
    ids.push(sid)
    if (!enrolled.has(sid)) {
      const r = await api('POST', '/academics/enrollments', { studentId: sid, schoolId, academicYearId: yearId, gradeLevel: c.grade, enrollmentType: 'new', enrollmentDate: year.startDate })
      if (r.status >= 300 && r.status !== 409) throw new Error(`enroll ${c.no} -> ${r.status} ${JSON.stringify(r.body?.message)}`)
      enrolled.add(sid)
    }
  }
  if (children.length > 1) {
    const name = `${last} family ${TAG}-${String(f).padStart(3, '0')}`
    let fam = famByName.get(name)
    if (!fam) fam = await must('POST', `/academics/schools/${schoolId}/families`, { schoolId, name, primaryContact: { name: `${parent.firstName} ${last}`, phone: fakePhone(`${TAG}F${f}`), email: fakeEmail(`${TAG}F${f}`) } })
    const fid = fam.id ?? fam.familyId
    const mem = await must('GET', `/academics/schools/${schoolId}/families/${fid}/members`)
    const have = new Set((mem.items ?? []).map((m) => m.studentId))
    for (const sid of ids) if (!have.has(sid)) await must('POST', `/academics/schools/${schoolId}/families/${fid}/members`, { studentId: sid })
  }
})
console.error(`students created this run: ${made}`)

// sibling rule: 2+ children 10% on tuition (idempotent by name)
const rules = await pageAll(api, `/finance/schools/${schoolId}/discount-rules`)
if (!rules.some((r) => r.name === `${TAG} sibling 10%`)) {
  await must('POST', `/finance/schools/${schoolId}/discount-rules`, { name: `${TAG} sibling 10%`, academicYearId: yearId, type: 'percentage', value: 10, applicableFeeTypes: ['tuition'], condition: { type: 'sibling', minSiblings: 2 }, priority: 1 })
}
console.error('discount rule ok. now bill: node scripts/finance-audit/bill.mjs')
