import { toast } from 'sonner'

/**
 * Endpoints the UI epic needs that the backend has not built yet (Platform
 * Core epic: courses edforge#1164 / #1180; classrooms proposed 2026-11-17;
 * school-wide classroom pages edforge#1247–#1251).
 * A page calls `backendPending` once per feature: every endpoint is logged,
 * and the first call per feature on a page load shows one toast, so testers
 * see what is still missing. A button that does nothing yet passes
 * `{ everyClick: true }`, so each click answers instead of only the first.
 * Grep `backendPending(` to find every place to wire once the backend lands.
 */
export type PendingEndpoint =
  | 'POST /academics/courses/validate'
  | 'GET /academics/courses/code-availability'
  | 'GET /academics/courses/:id/impact'
  | 'POST /academics/sections/check'
  | 'GET /academics/sections/identifier-availability'
  | 'GET /academics/sections/availability'
  | 'GET /academics/sections/:id/impact'
  | 'POST /academics/sections/:id/close'
  | 'GET /academics/sections/:id/roster.pdf'
  | 'POST /academics/sections/:id/students/:studentId/move'
  | 'POST|PATCH /academics/sections · meetings[]'
  | 'POST|PATCH /academics/sections · staff[] with positions'
  | 'POST|PATCH /academics/sections · educationalEnvironment, instructionLanguage'
  | 'PATCH /academics/sections/:id · effectiveDate'
  | 'DELETE /academics/section-attendance · clear a saved mark'
  | 'GET /academics/attendance/overview · academicYearId, meetsToday, policy rates'
  | 'GET /academics/grades/summary · policy pass mark, termId'
  | 'PATCH /academics/grading-policies/:id · gpaScale, schemeType, divisions'
  | 'GET /academics/attendance/reports/monthly · school-calendar month'
  | 'POST /messages · classroom teachers, guardians of absent students'
  | 'GET /academics/courses · gradeLevel, usage counts (edforge#1253)'
  | 'PATCH /academics/courses/:id · isActive, requirement, archive (edforge#1254)'
  | 'GET /academics/learning-standards (edforge#1255)'
  | 'GET /academics/grade-level-rules · compulsory subjects per band (edforge#1256)'
  | 'GET /academics/students · total, sort, guardian phone and search (edforge#1257)'
  | 'POST /academics/schools/:s/years/:y/students/:id/re-enroll · merge records, test flag (edforge#1258)'
  | 'POST /academics/schools/:s/years/:y/admissions · one-call admit (edforge#1259)'
  | 'PATCH /academics/students/:id · section, roll, boarder, transport, parents, documents (edforge#1260)'
  | 'Guardian roles, shared guardians, family search (edforge#1261)'
  | 'Enrollment exit reasons, transfer certificate, movements (edforge#1262)'
  | 'POST /academics/students/import · dry run, returning match, saved mappings (edforge#1263)'

const announced = new Set<string>()
const lastClick = new Map<string, string | number>()

export function backendPending(feature: string, endpoints: PendingEndpoint[], opts: { everyClick?: boolean } = {}): void {
  for (const endpoint of endpoints) console.info(`[backend-pending] ${feature}: ${endpoint}`)
  const title = `${feature}: waiting on the backend`
  const description = endpoints.join(' · ')
  if (opts.everyClick) {
    // A fresh toast per click: reusing an id updates the toast in place
    // without restarting its timer, so a click near its end showed nothing.
    const previous = lastClick.get(feature)
    if (previous !== undefined) toast.dismiss(previous)
    lastClick.set(feature, toast.info(title, { description }))
    return
  }
  if (announced.has(feature)) return
  announced.add(feature)
  toast.info(title, { id: `backend-pending:${feature}`, description })
}

export function resetBackendPendingForTest(): void {
  announced.clear()
  lastClick.clear()
}
