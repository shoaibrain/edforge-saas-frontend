/** Test only: the approved design's words for kinds and actions, as this package's ids. */
import type { KindId } from './kinds'

export const KIND_IDS: Record<string, KindId> = {
  Student: 'student', Staff: 'staff', 'Contact (family)': 'contact', Enrollment: 'enrollment', 'Section (class)': 'section',
  Course: 'course', Exam: 'exam', Score: 'score', Attendance: 'attendance', 'Absence note': 'absence-note', Leave: 'leave',
  Invoice: 'invoice', Payment: 'payment', Fee: 'fee', 'Room and bed': 'room', 'Health visit': 'health-visit', Incident: 'incident',
  Bus: 'bus', Route: 'route', Message: 'message', 'Notice and form': 'notice', Inquiry: 'inquiry', Loan: 'loan', 'School document': 'school-document',
}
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
  'Propose a credit note': 'propose-credit-note', 'Credit note': 'propose-credit-note', 'Ask to void this invoice': 'ask-to-void', 'Void this invoice': 'void-invoice', 'Print receipt': 'print-receipt', 'Ask to refund': 'ask-to-refund',
  'Move a student': 'move-student', 'Print room list': 'print-room-list', 'Call family': 'call-family', 'Print note': 'print-note',
  'Tell the family': 'tell-family', Print: 'print', 'Retire bus': 'retire-bus', 'Edit stops': 'edit-stops', 'Print route sheet': 'print-route-sheet',
  'New post': 'post-to-class', Message: 'message-teacher', 'Assign papers': 'assign-papers', 'Print schedule': 'print-schedule', Share: 'share',
  Mute: 'mute', 'Leave conversation': 'leave-conversation', 'Close inquiry': 'close-inquiry', Replace: 'replace', Remove: 'remove',
}
const words = (label: string) =>
  label
    .replace(/ \(quiet\)$/, '')
    .replace(/\$[\d,.]+/, '…')
    .replace('{amount}', '…')
    .replace(/^Remind (Sarah|\{name\})$/, 'Remind')
    .replace(/^(Ethan|\{name\}) | for Ethan$/, '')
    .replace(/^Give bed (N|\{bed\})$/, 'Give bed')
    .replace(/^Message (Claire Greene|\{name\})$/, 'Message')
    .replace(/^Assign (\d+|\{count\}) papers?$/, 'Assign papers')
/** An unmapped label comes back as itself, so it can never match an id. */
export const actionId = (label: string) => ACTION_IDS[words(label)] ?? `no id for "${label}"`
