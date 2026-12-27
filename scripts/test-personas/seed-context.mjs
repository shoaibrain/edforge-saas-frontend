/**
 * Reads, writes and the refusals shared by the two seed rounds.
 * `call(persona, method, path, body, headers)` returns `{ status, body }`.
 */
import { LATE_JOINERS, addDays } from './seed-data.mjs'

export const SEED_SCHOOL = 'DPPSW'
export const HOME_SCHOOL = 'QASARAS'
const SINK_PATHS = ['/users/test-sink', '/messages/test-sink']

/** The same UUID for the same name, so a repeated write is recognised. */
export async function stableUuid(name) {
  const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)))].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export const list = (body) => body?.items ?? body?.data ?? (Array.isArray(body) ? body : [])

export async function openSeed({ call, apply, log }) {
  const report = { made: [], kept: [], planned: [], failed: [] }

  const read = async (path, { optional = false, as = 'admin' } = {}) => {
    const res = await call(as, 'GET', path)
    if (res.status === 404 && optional) return undefined
    if (res.status >= 300) throw new Error(`GET ${path.split('?')[0]} answered ${res.status}`)
    return res.body
  }
  const readAll = async (path, limit = 200) => {
    const items = []
    let cursor
    do {
      const body = await read(`${path}${path.includes('?') ? '&' : '?'}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
      items.push(...list(body))
      cursor = body.lastEvaluatedKey ?? body.nextCursor ?? body.cursor
    } while (cursor)
    return items
  }

  /** One write. A dry run only records it; 409 means a run before this one made it. */
  const write = async (what, method, path, body, { as = 'admin', headers } = {}) => {
    if (!apply) {
      report.planned.push(what)
      return undefined
    }
    const res = await call(as, method, path, body, headers)
    // Only a real duplicate counts as made before; any other refusal is a failure. A holiday takes no attendance.
    const duplicate = res.status === 409 && /ALREADY|EXIST|DUPLICATE/i.test(`${res.body?.code ?? ''} ${res.body?.message ?? ''}`)
    if (duplicate || res.body?.code === 'DATE_NOT_INSTRUCTIONAL') {
      report.kept.push(what)
      return undefined
    }
    if (res.status >= 300) {
      report.failed.push(`${what}: ${res.status} ${res.body?.code ?? res.body?.error ?? ''}`.trim())
      log(report.failed.at(-1))
      return undefined
    }
    // A bulk save answers 2xx and names the rows it did not keep.
    const lost = res.body?.errors ?? []
    if (lost.length) {
      report.failed.push(`${what}: ${lost.length} rows not saved (${[...new Set(lost.map((e) => e.error))].join(', ')})`)
      log(report.failed.at(-1))
      return res.body
    }
    report.made.push(what)
    log(what)
    return res.body ?? {}
  }
  const kept = (what) => report.kept.push(what)

  if (apply) {
    for (const path of SINK_PATHS) {
      const res = await call('admin', 'GET', path)
      if (res.status !== 200) throw new Error(`Refused: the test sink ${path} is off (${res.status}), so a message could leave. Nothing was written.`)
    }
  }

  const schools = list(await read('/schools'))
  const school = schools.find((s) => s.schoolCode === SEED_SCHOOL)
  const home = schools.find((s) => s.schoolCode === HOME_SCHOOL)
  if (!school || !home) throw new Error(`The test tenant has no school ${SEED_SCHOOL} or ${HOME_SCHOOL}`)
  const year = list(await read(`/schools/${school.schoolId}/academic-years`)).find((y) => y.isCurrent)
  if (!year) throw new Error(`${SEED_SCHOOL} has no current year`)
  const sid = school.schoolId
  const yid = year.yearId

  /** Where a back-filled history starts for one student: three months ago, or one for the two who join late. */
  const historyStart = (studentNumber, today) => {
    const start = addDays(today, -(LATE_JOINERS.has(studentNumber) ? 30 : 90))
    return start > year.startDate.slice(0, 10) ? start : year.startDate.slice(0, 10)
  }

  /**
   * Mark a classroom from each seat's own date through `today`. The API takes
   * no mark from before a student was seated, and no seat can be back-dated,
   * so history grows with each later run. A day already recorded is left alone.
   */
  const markAttendance = async (section, numbers, ids, statusFor, today, history = false) => {
    const seats = (await read(`/academics/sections/${section.sectionId}/students?schoolId=${sid}&limit=200`)).students ?? []
    const roster = numbers.map((n) => ({ n, id: ids[n], from: seats.find((r) => r.studentId === ids[n])?.enrolledAt?.slice(0, 10) })).filter((s) => s.from)
    if (!roster.length) {
      if (!apply) report.planned.push(`attendance ${section.sectionNumber} from the seat date`)
      return
    }
    // A seat starts the day it is added. With `history`, correct that first (school leaders only).
    if (history) {
      const onDay = {}
      for (const student of roster) {
        const start = historyStart(student.n, today)
        onDay[start] ??= (await read(`/academics/sections/${section.sectionId}/students?schoolId=${sid}&date=${start}&limit=200`)).students ?? []
        const covered = onDay[start]
        const what = `begin date ${section.sectionNumber} ${student.n}`
        if (covered.some((r) => r.studentId === student.id)) {
          kept(what)
          student.from = start
        } else if ((await write(what, 'PATCH', `/academics/sections/${section.sectionId}/students/${student.id}/begin-date?schoolId=${sid}`, { beginDate: start })) || !apply) {
          student.from = start
        }
      }
    }
    const first = roster.map((s) => s.from).sort()[0]
    const calendar = list(await read(`/schools/${sid}/calendar-dates?startDate=${first}&endDate=${today}&limit=200`))
    for (const date of calendar.filter((d) => d.isInstructionalDay && d.date >= first && d.date <= today).map((d) => d.date).sort()) {
      const what = `attendance ${section.sectionNumber} ${date}`
      if (list(await read(`/academics/section-attendance?sectionId=${section.sectionId}&schoolId=${sid}&date=${date}`)).length) kept(what)
      else await write(what, 'POST', '/academics/section-attendance/bulk', { schoolId: sid, sectionId: section.sectionId, academicYearId: yid, date, records: roster.filter((s) => s.from <= date).map((s) => ({ studentId: s.id, status: statusFor(s.n, date) })) })
    }
  }

  return { report, read, readAll, write, kept, markAttendance, home, sid, year, yid }
}
