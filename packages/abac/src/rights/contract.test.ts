/**
 * Holds KIND_RIGHTS to the locked dock contract, which lives in the private
 * design repository and is never copied here. Runs where EDFORGE_DESIGN_DIR
 * points at a checkout of it (the design-gate job, a local run); skipped elsewhere.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { KIND_RIGHTS, type KindId } from './kinds'

const dir = process.env.EDFORGE_DESIGN_DIR
const file = dir ? join(dir, 'language/dock/kinds.mjs') : ''
const run = Boolean(dir && existsSync(file))

const KIND_IDS: Record<string, KindId> = {
  Student: 'student', Staff: 'staff', 'Contact (family)': 'contact', Enrollment: 'enrollment', 'Section (class)': 'section',
  Course: 'course', Exam: 'exam', Score: 'score', Attendance: 'attendance', 'Absence note': 'absence-note', Leave: 'leave',
  Invoice: 'invoice', Payment: 'payment', Fee: 'fee', 'Room and bed': 'room', 'Health visit': 'health-visit', Incident: 'incident',
  Bus: 'bus', Route: 'route', Message: 'message', 'Notice and form': 'notice', Inquiry: 'inquiry', Loan: 'loan', 'School document': 'school-document',
}
const holder = (h: string) => (h === '*staff in a colleague group' ? 'colleague-group' : h)
const state = (s: string) => s.replace(/ /g, '-')

type DesignKind = { kind: string; create: { roles: string[] } | null; job: Record<string, Record<string, string[]>>; more: Record<string, string[]> }

// A plain module with one export and no imports; read as text so no bundler resolves a path outside the repo.
const KINDS: DesignKind[] = run
  ? (new Function(`${readFileSync(file, 'utf8').replace(/^export const /gm, 'const ')}\nreturn KINDS`)() as DesignKind[])
  : []

describe('KIND_RIGHTS matches the locked dock contract', () => {
  it.skipIf(run)('runs only with EDFORGE_DESIGN_DIR set to the design repository', () => {})
  it.runIf(run)('names every kind once', () => {
    expect(KINDS.map((k) => KIND_IDS[k.kind]).sort()).toEqual(Object.keys(KIND_RIGHTS).sort())
  })
  for (const k of KINDS) {
    const id = KIND_IDS[k.kind]
    it(`${k.kind}: create, jobs and More`, () => {
      const ours = KIND_RIGHTS[id]
      expect([...ours.create].sort()).toEqual([...(k.create?.roles ?? [])].sort())
      const jobs = Object.fromEntries(Object.entries(k.job).map(([h, by]) => [holder(h), Object.fromEntries(Object.entries(by).map(([s, labels]) => [state(s), { n: labels.length, quiet: labels.length === 1 && /\(quiet\)$/.test(labels[0]) }]))]))
      const mine = Object.fromEntries(Object.entries(ours.job).map(([h, by]) => [h, Object.fromEntries(Object.entries(by ?? {}).map(([s, job]) => [s, { n: job.actions.length, quiet: Boolean(job.quiet) }]))]))
      expect(mine).toEqual(jobs)
      const more = Object.fromEntries(Object.entries(k.more).map(([h, items]) => [holder(h), items.length]))
      expect(Object.fromEntries(Object.entries(ours.more).map(([h, items]) => [h, items?.length ?? 0]))).toEqual(more)
    })
  }
})
