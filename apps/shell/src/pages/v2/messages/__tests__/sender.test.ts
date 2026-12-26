import { describe, expect, it } from 'vitest'
import type { Conversation } from '@edforge/api-client/hooks'
type ConversationMember = Conversation['members'][number]
import { senderOf } from '../sender'

const SCHOOL = '11111111-1111-4111-8111-111111111111'
const words = { office: 'School office', someone: 'Someone' }
const members: ConversationMember[] = [
  { party: { kind: 'guardian', id: 'g1' }, label: 'Christina Webb' },
  { party: { kind: 'office', id: SCHOOL }, label: 'School office' },
]
const officeReply = { sender: { kind: 'office' as const, id: SCHOOL }, sentBy: { kind: 'staff' as const, id: 's14' } }
const names = (id: string) => (id === 's14' ? 'Laura Brooks' : undefined)

describe('who a message reads as from', () => {
  it('an office reply reaches a family as the office, never the staff member', () => {
    expect(senderOf(officeReply, members, false, words, names)).toEqual({ name: 'School office' })
  })

  it('staff see who wrote an office reply', () => {
    expect(senderOf(officeReply, members, true, words, names)).toEqual({ name: 'School office', writtenBy: 'Laura Brooks' })
  })

  it('a member reads by their name, a nameless one as Someone', () => {
    expect(senderOf({ sender: { kind: 'guardian', id: 'g1' } }, members, true, words)).toEqual({ name: 'Christina Webb' })
    expect(senderOf({ sender: { kind: 'staff', id: 'zz' } }, members, true, words)).toEqual({ name: 'Someone' })
  })
})
