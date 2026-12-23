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
/** The contract's words for each action, with its sample values taken out (`words`). */
const ACTION_IDS: Record<string, string> = {
  'Take …': 'take-payment', 'Take payment': 'take-payment', 'Pay …': 'pay', Remind: 'remind', 'Send receipt': 'send-receipt',
  'Review details': 'review-details', 'Finish leaving': 'finish-leaving', 'Add a reason': 'add-absence-reason', 'Ask for leave': 'ask-for-leave',
  'Give a login': 'give-login', 'Take attendance': 'take-attendance', 'Enter scores': 'enter-scores', 'Remind the teacher': 'remind-teacher',
  Schedule: 'schedule', 'Publish results': 'publish-results', 'Put the families on the text queue': 'queue-texts',
  Approve: 'approve', Decline: 'decline', 'Give bed': 'give-bed', 'Take night attendance': 'take-night-attendance', 'Send home': 'send-home',
  'Back to class': 'back-to-class', 'Close incident': 'close-incident', 'Add the new inspection': 'add-inspection', 'Start the trip': 'start-trip',
  'Board students': 'board-students', 'Write to the office': 'write-to-office', "Remind who hasn't answered": 'remind-unanswered',
  "Tell the school I've read it": 'mark-read', 'Sign and send': 'sign-and-send', Reply: 'reply', 'Invite to visit': 'invite-to-visit', Admit: 'admit',
  'Lend a book': 'lend-book', 'Edit details': 'edit-details', 'Print report card': 'print-report-card', 'Print ID card': 'print-id-card',
  'is leaving the school': 'start-leaving', 'Record leave': 'record-leave', 'Edit contact': 'edit-contact', 'Print statement': 'print-statement',
  'Post to the class': 'post-to-class', 'Print the list': 'print-list', 'Change teacher': 'change-teacher', Edit: 'edit', 'Retire course': 'retire-course',
  'Print hall sheets': 'print-hall-sheets', 'Cancel exam': 'cancel-exam', 'Cancel my request': 'cancel-request', 'Print invoice': 'print-invoice',
  'Propose a credit note': 'propose-credit-note', 'Ask to void this invoice': 'ask-to-void', 'Print receipt': 'print-receipt', 'Ask to refund': 'ask-to-refund',
  'Move a student': 'move-student', 'Print room list': 'print-room-list', 'Call family': 'call-family', 'Print note': 'print-note',
  'Tell the family': 'tell-family', Print: 'print', 'Retire bus': 'retire-bus', 'Edit stops': 'edit-stops', 'Print route sheet': 'print-route-sheet',
  Mute: 'mute', 'Leave conversation': 'leave-conversation', 'Close inquiry': 'close-inquiry', Replace: 'replace', Remove: 'remove',
}
const words = (label: string) =>
  label
    .replace(/ \(quiet\)$/, '')
    .replace(/\$[\d,.]+/, '…')
    .replace(/^Remind Sarah$/, 'Remind')
    .replace(/^Ethan | for Ethan$/, '')
    .replace(/^Give bed N$/, 'Give bed')
/** An unmapped label comes back as itself, so it can never match an id. */
const actionId = (label: string) => ACTION_IDS[words(label)] ?? `no id for "${label}"`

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
      const jobs = Object.fromEntries(Object.entries(k.job).map(([h, by]) => [holder(h), Object.fromEntries(Object.entries(by).map(([s, labels]) => [state(s), { actions: labels.map(actionId), quiet: labels.length === 1 && / \(quiet\)$/.test(labels[0]) }]))]))
      const mine = Object.fromEntries(Object.entries(ours.job).map(([h, by]) => [h, Object.fromEntries(Object.entries(by ?? {}).map(([s, job]) => [s, { actions: job.actions, quiet: Boolean(job.quiet) }]))]))
      expect(mine).toEqual(jobs)
      expect(ours.more).toEqual(Object.fromEntries(Object.entries(k.more).map(([h, items]) => [holder(h), items.map(actionId)])))
    })
  }
})
