/**
 * Who may do what to each Ed-Fi kind: the rights behind the dock (DK-16).
 * Each kind lists who creates it, the one job a persona gets in each record
 * state, and the persona's More items, destructive last. A persona not named
 * gets no job. The words on screen belong to the screens; these are ids.
 *
 * `self` is the person the record is about (their own staff record or leave).
 */

import type { Persona } from './personas'

export type KindId =
  | 'student'
  | 'staff'
  | 'contact'
  | 'enrollment'
  | 'section'
  | 'course'
  | 'exam'
  | 'score'
  | 'attendance'
  | 'absence-note'
  | 'leave'
  | 'invoice'
  | 'payment'
  | 'fee'
  | 'room'
  | 'health-visit'
  | 'incident'
  | 'bus'
  | 'route'
  | 'message'
  | 'notice'
  | 'inquiry'
  | 'loan'
  | 'school-document'

/**
 * Who a rule names: a persona, the record's own person, any staff, anyone, or
 * a staff member in a colleague group (a conversation among staff).
 */
export type Holder = Persona | 'self' | '*staff' | '*all' | 'colleague-group'

/**
 * The one job: the first action is the filled button, the second its quiet
 * partner. A quiet job (`quiet: true`) has no filled button at all.
 */
export interface Job {
  actions: readonly string[]
  quiet?: boolean
}

export interface KindRights {
  create: readonly Holder[]
  /** holder → record state → job. `default` is the job in any state. */
  job: Partial<Record<Holder, Record<string, Job>>>
  more: Partial<Record<Holder, readonly string[]>>
}

const LEAD = ['admin', 'principal', 'vice-principal'] as const

const each = <T>(holders: readonly Holder[], value: T): Partial<Record<Holder, T>> =>
  Object.fromEntries(holders.map((h) => [h, value])) as Partial<Record<Holder, T>>

const j = (...actions: string[]): Job => ({ actions })
const quiet = (action: string): Job => ({ actions: [action], quiet: true })

export const KIND_RIGHTS: Record<KindId, KindRights> = {
  student: {
    create: ['admin', 'principal'],
    job: {
      admin: { owes: j('take-payment', 'remind'), 'needs-review': j('review-details'), leaving: j('finish-leaving') },
      accountant: { owes: j('take-payment', 'remind') },
      teacher: { 'absence-no-reason': j('add-absence-reason') },
      parent: { owes: j('pay') },
    },
    more: {
      admin: ['edit-details', 'print-report-card', 'print-id-card', 'start-leaving'],
      ...each(['principal', 'vice-principal'], ['print-report-card', 'print-id-card']),
    },
  },
  staff: {
    create: ['admin', 'principal'],
    job: { self: { default: j('ask-for-leave') }, admin: { 'no-login': j('give-login') } },
    more: { admin: ['edit-details', 'record-leave', 'give-login', 'print-id-card'], principal: ['record-leave', 'print-id-card'] },
  },
  contact: {
    create: [],
    job: each(['admin', 'accountant'], { owes: j('take-payment', 'remind') }),
    more: each(['admin', 'accountant'], ['edit-contact', 'print-statement']),
  },
  enrollment: { create: ['admin', 'principal'], job: {}, more: {} },
  section: {
    create: ['admin', 'principal'],
    job: { teacher: { default: j('post-to-class', 'take-attendance'), 'scores-due': j('enter-scores') }, parent: { default: j('message-teacher') } },
    more: each(LEAD, ['change-teacher', 'print-list']),
  },
  course: { create: ['admin', 'principal'], job: {}, more: { admin: ['edit', 'retire-course'] } },
  exam: {
    create: [...LEAD],
    job: { ...each(LEAD, { 'setters-missing': j('assign-papers', 'print-schedule'), closed: j('publish-results') }), teacher: { 'in-progress': j('enter-scores') } },
    more: each(LEAD, ['edit', 'print-hall-sheets', 'cancel-exam']),
  },
  score: { create: [], job: { teacher: { due: j('enter-scores') } }, more: {} },
  attendance: { create: [], job: { teacher: { due: j('take-attendance') } }, more: {} },
  'absence-note': {
    create: [],
    job: each(['admin', 'staff'], { ready: j('queue-texts') }),
    more: {},
  },
  leave: {
    create: ['admin', 'principal'],
    job: each(LEAD, { waiting: j('approve', 'decline') }),
    more: { self: ['cancel-request'] },
  },
  invoice: {
    create: ['admin', 'accountant', 'principal'],
    job: {
      ...each(['admin', 'accountant'], { owes: j('take-payment', 'remind'), paid: quiet('send-receipt') }),
      admin: { owes: j('take-payment', 'remind'), paid: quiet('send-receipt'), 'void-asked': j('approve', 'decline') },
      principal: { 'void-asked': j('approve', 'decline'), owes: quiet('remind') },
      parent: { owes: j('pay') },
    },
    more: {
      admin: ['print-invoice', 'propose-credit-note', 'void-invoice'],
      accountant: ['print-invoice', 'propose-credit-note', 'ask-to-void'],
      principal: ['print-invoice', 'void-invoice'],
    },
  },
  payment: {
    create: ['admin', 'accountant', 'principal'],
    job: {
      ...each(['admin', 'accountant', 'vice-principal'], { default: j('share', 'print') }),
      ...each(['admin', 'principal'], { default: j('share', 'print'), 'refund-asked': j('approve', 'decline') }),
    },
    more: {},
  },
  fee: { create: [], job: {}, more: {} },
  room: {
    create: ['admin', 'warden'],
    job: { admin: { 'bed-free': j('give-bed') }, warden: { 'bed-free': j('give-bed'), 'roll-due': j('take-night-attendance') } },
    more: each(['admin', 'warden'], ['move-student', 'print-room-list']),
  },
  'health-visit': {
    create: ['nurse', 'warden'],
    job: { nurse: { open: j('send-home', 'back-to-class') } },
    more: { nurse: ['call-family', 'print-note'] },
  },
  incident: {
    create: [...LEAD, 'warden', 'caretaker'],
    job: each(LEAD, { open: j('close-incident') }),
    more: each(LEAD, ['tell-family', 'print']),
  },
  bus: { create: ['admin'], job: { admin: { 'inspection-due': j('add-inspection') } }, more: { admin: ['edit', 'retire-bus'] } },
  route: {
    create: ['admin'],
    job: { driver: { 'trip-due': j('start-trip') }, helper: { 'trip-live': j('board-students') } },
    more: { admin: ['edit-stops', 'print-route-sheet'] },
  },
  message: {
    create: ['*staff'],
    job: each(['parent', 'student'], { 'school-segment': j('write-to-office') }),
    more: { '*all': ['mute'], 'colleague-group': ['mute', 'leave-conversation'] },
  },
  notice: {
    create: [...LEAD, 'teacher', 'staff'],
    job: {
      ...each([...LEAD, 'teacher', 'staff'], { unanswered: j('remind-unanswered') }),
      parent: { 'unread-notice': j('mark-read'), 'unanswered-form': j('sign-and-send') },
      student: { 'unread-notice': j('mark-read') },
    },
    more: {},
  },
  inquiry: {
    create: [...LEAD, 'staff'],
    job: each([...LEAD, 'staff'], { new: j('reply', 'invite-to-visit'), visited: j('admit') }),
    more: each(LEAD, ['close-inquiry']),
  },
  loan: { create: [], job: { librarian: { default: j('lend-book') } }, more: {} },
  'school-document': { create: ['admin'], job: {}, more: { admin: ['replace', 'remove'] } },
}
