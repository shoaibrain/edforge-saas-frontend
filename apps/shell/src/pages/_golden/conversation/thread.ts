/**
 * The Conversation golden page's data: Claire Greene, a Grade 11 teacher at
 * Alder Ridge School, on Wed Feb 10, 2027 at 10:48 AM, as the locked
 * pending-conversations-conversations frame draws her Colleagues segment.
 */
import type { ConversationDay, ConversationFace, ConversationMessage } from '@edforge/ui'

export const CONVERSATION_STATES = ['default', 'thread', 'sending', 'failed', 'empty', 'loading', 'error', 'big'] as const
export type ConversationState = (typeof CONVERSATION_STATES)[number]

const face = (id: string, name: string): ConversationFace => ({ id, name })
const ME = face('cg', 'Claire Greene')
export const PEOPLE = {
  daniel: face('do', 'Daniel Okafor'),
  ryan: face('rd', 'Ryan Doyle'),
  dominic: face('dc', 'Dominic Cooper'),
  rebecca: face('rs', 'Rebecca Sanders'),
  jasmine: face('jg', 'Jasmine Garcia'),
  nathan: face('nl', 'Nathan Lawson'),
  margaret: face('mw', 'Margaret Whitfield'),
  paul: face('pr', 'Paul Rivera'),
}
const { daniel, ryan, dominic, rebecca, jasmine } = PEOPLE

export const MEMBERS = [daniel, ryan, dominic, rebecca, jasmine]

export interface ListRow {
  id: string
  title: string
  at: string
  preview: string
  faces: ConversationFace[]
  unread?: number
}

export const ROWS: ListRow[] = [
  { id: 'ptm', title: 'Conferences · Feb 24', at: '10:20 AM', preview: "Nathan: I'll put the room list at the gate.", faces: [PEOPLE.nathan, daniel], unread: 2 },
  { id: 'g11', title: 'Grade 11 teachers', at: '10:42 AM', preview: 'Daniel: Booked. The office has it on the room list.', faces: [daniel, ryan] },
  { id: 'exam', title: 'Exam committee', at: 'Yesterday', preview: 'Ryan: Hall B seating is up on the notice board.', faces: [PEOPLE.margaret, daniel] },
  { id: 'cover', title: 'Paul Rivera', at: 'Yesterday', preview: 'Yes, I can take your period 4 on Thursday.', faces: [PEOPLE.paul] },
]

const MORE: [string, string, ConversationFace[]][] = [
  ['Library committee', 'Sabrina: New Spanish readers arrived for Grades 5 and 6.', [face('sm', 'Sabrina Morales'), face('at', 'Angelina Turner')]],
  ['Sports day', 'Richard: House lists are pinned in the staff room.', [face('rb', 'Richard Brennan'), face('pr', 'Paul Rivera')]],
  ['Science teachers', 'Rebecca: Lab stock count is on Thursday.', [face('rd', 'Ryan Doyle'), face('rs', 'Rebecca Sanders')]],
  ['Primary teachers', 'Allison: Handwriting week starts on Feb 17.', [face('at', 'Angelina Turner'), face('ap', 'Allison Porter')]],
  ['Bus 2 crew', 'Walter: Mill Creek stop moved to the plaza side.', [face('rt', 'Robert Turner'), face('wd', 'Walter Dawson')]],
  ['Spring concert', 'Kyle: Practice in the hall at 3:30 PM.', [face('kl', 'Kyle Lindgren'), face('at', 'Angelina Turner')]],
]
const WHEN = ['Feb 5', 'Feb 2', 'Jan 30', 'Jan 26', 'Jan 20', 'Jan 13', 'December']

export function bigRows(): ListRow[] {
  return Array.from({ length: 20 }, (_, i) => {
    const [title, preview, faces] = MORE[i % MORE.length]
    return { id: `x${i}`, title, preview, at: WHEN[Math.min(6, Math.floor(i / 3))], faces }
  })
}

const today: ConversationMessage[] = [
  { id: 'm1', from: daniel, at: '9:40 AM', text: 'Winter term scores for Grade 11 are due Friday, Feb 26, so report cards can go home before March.' },
  { id: 'm2', from: ryan, at: '9:52 AM', text: 'Science practical scores will be in by Tuesday.', readBy: [rebecca] },
  {
    id: 'm3',
    from: ME,
    mine: true,
    at: '10:06 AM',
    text: 'Unit test scores are in for 11 A, apart from two retests on Thursday.',
    replyTo: { name: 'Daniel', text: 'Winter term scores for Grade 11 are due Friday, Feb 26, so report cards can go home before March.' },
  },
  { id: 'm4', from: dominic, at: '10:15 AM', text: 'The computer lab is free on Thursday, period 3, if the retest needs a room.' },
  { id: 'm5', from: ME, mine: true, at: '10:31 AM', text: 'That works. Thursday, period 3, in the computer lab.', readBy: [ryan] },
  { id: 'm6', from: daniel, at: '10:42 AM', text: 'Booked. The office has it on the room list.', readBy: [dominic, jasmine] },
]

const EARLIER: ConversationMessage[] = [
  { id: 'e1', from: rebecca, at: '9:12 AM', text: 'Is the lab book list final for 11 B?' },
  { id: 'e2', from: ryan, at: '9:40 AM', text: 'Yes. Copies are with the office.' },
  { id: 'e3', from: jasmine, at: '11:05 AM', text: 'Spanish essay topics went out to both sections today.' },
  { id: 'e4', from: daniel, at: '12:30 PM', text: 'Please keep homework light during exam week.' },
  { id: 'e5', from: dominic, at: '2:15 PM', text: 'Lab is closed Tuesday afternoon for the power work.' },
  { id: 'e6', from: ME, mine: true, at: '3:02 PM', text: '11 A will use the hall for the math test instead.' },
]

const MINE = 'I’ll bring the retest papers to the lab at 10:50.'

export function threadDays(state: ConversationState): ConversationDay[] {
  const msgs = [...today]
  if (state === 'sending') msgs.push({ id: 'q', from: ME, mine: true, at: '10:47 AM', text: MINE, status: 'queued' })
  if (state === 'failed') msgs.push({ id: 'f', from: ME, mine: true, at: '10:47 AM', text: MINE, status: 'failed' })
  const days: ConversationDay[] = [{ id: 'today', lead: 'Today', date: 'Wednesday, Feb 10', messages: msgs }]
  if (state === 'big') days.unshift({ id: 'feb9', lead: 'Tuesday', date: 'Feb 9', messages: EARLIER })
  return days
}
