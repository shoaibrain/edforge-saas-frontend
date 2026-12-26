/**
 * Who a message reads as from. A reply sent as the school office reaches a
 * family as the office, never as the staff member who wrote it; staff see the
 * writer too (#2200, `sentBy` is for staff only).
 */
import type { ConversationPartyDto as ConversationParty } from '@aibrains/shared-types'
import type { Conversation, ConversationPage } from '@edforge/api-client/hooks'
import { partyKey } from './conversation-model'

type ConversationMember = Conversation['members'][number]
type ConversationMessage = ConversationPage['items'][number]

export interface SenderWords {
  office: string
  someone: string
}

export interface Sender {
  name: string
  /** The staff member who wrote an office reply: shown to staff only. */
  writtenBy?: string
}

export function senderOf(
  m: Pick<ConversationMessage, 'sender' | 'sentBy'>,
  members: readonly ConversationMember[],
  viewerIsStaff: boolean,
  words: SenderWords,
  staffName?: (staffId: string) => string | undefined,
): Sender {
  const label = (p: ConversationParty) => members.find((x) => partyKey(x.party) === partyKey(p))?.label?.trim()
  if (m.sender.kind === 'office') {
    const writer = viewerIsStaff && m.sentBy ? (staffName?.(m.sentBy.id) ?? label(m.sentBy)) : undefined
    return writer ? { name: words.office, writtenBy: writer } : { name: words.office }
  }
  return { name: label(m.sender) || words.someone }
}
