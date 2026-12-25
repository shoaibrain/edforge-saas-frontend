/**
 * The local copies of contracts @aibrains/shared-types doesn't have yet. When a
 * line fails the package has caught up: import its type and delete our copy.
 */
import { expect, it } from 'vitest'
import * as published from '@aibrains/shared-types'

const names = Object.keys(published)

it('StaffActivity is not published, so we keep ours in kinds/unpublished.ts (edforge PR 2430)', () => {
  expect(names.filter((known) => /activityBand|presenceSummary|presenceItem/i.test(known)), 'Published now: replace StaffActivity').toEqual([])
})

it.each([
  ['putCalendarEventDetailSchema', 'DayEvents and DayEventDetail'],
  ['guardianFormRemindResultSchema', 'FormReminded, and sent and skipped on NoticeReminded'],
  ['leaveConversationResultSchema', 'Conversation.muted and event on ConversationPage'],
  ['conversationRecipientsSchema', 'Recipient'],
  ['absenceAutoNoticeSchema', 'AbsenceAutoNotice'],
])('%s is not published, so we keep %s in kinds/unpublished.ts', (name, copy) => {
  expect(names, `Published now: replace ${copy}`).not.toContain(name)
})

it('the staff summary has no leaveWaiting, so we keep WaitingLeave in kinds/unpublished.ts', () => {
  expect(Object.keys(published.staffSummarySchema.shape), 'Published now: replace WaitingLeave').not.toContain('leaveWaiting')
})

it('messages from the school do not name the student, so we keep SchoolMessage in kinds/unpublished.ts (edforge PR 2497)', () => {
  expect(Object.keys(published.systemInboxItemSchema.shape), 'Published now: replace SchoolMessage').not.toContain('studentId')
})

it('the cover offer action has no release, so we keep it in kinds/unpublished.ts (edforge PR 2582)', () => {
  expect(published.coverOfferActionSchema.shape.action.options, 'Published now: replace CoverOfferAction and the released fields').not.toContain('release')
})
