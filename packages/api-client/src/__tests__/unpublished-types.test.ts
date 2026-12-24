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
  ['hostelFeePreviewResponseSchema', 'HostelFeePreview'],
  ['myTripSchema', 'MyTrip'],
  ['boardingScansResponseSchema', 'RiderScan, and BoardingScanResult in kinds/transport.ts'],
  ['lessonPlanSchema', 'LessonPlan and LessonCoverage'],
  ['classroomStreamSchema', 'ClassPost and PostComment'],
  ['putCalendarEventDetailSchema', 'DayEvents and DayEventDetail'],
  ['noticeReadersSchema', 'NoticeReaders, NoticePerson and NoticeReminded'],
  ['conversationOfficeSchema', 'OfficeDesk, Conversation and ConversationPage.office'],
  ['conversationAttachmentThumbnailSchema', 'MessageFile, MessageThumbnail and FirstMessage'],
  ['guardianFormRemindResultSchema', 'FormReminded, and sent and skipped on NoticeReminded'],
  ['leaveConversationResultSchema', 'Conversation.muted and event on ConversationPage'],
  ['conversationRecipientsSchema', 'Recipient'],
  ['absenceAutoNoticeSchema', 'AbsenceAutoNotice'],
  ['RESIDENCE_ROOM_RULES', 'RoomFacts and Stay'],
  ['transportRidersQuerySchema', 'RiderPlan and BusRoute'],
  ['attendanceNudgeRequestSchema', 'AttendanceReminder and ReminderOutcome'],
])('%s is not published, so we keep %s in kinds/unpublished.ts', (name, copy) => {
  expect(names, `Published now: replace ${copy}`).not.toContain(name)
})

it('the staff summary has no leaveWaiting, so we keep WaitingLeave in kinds/unpublished.ts', () => {
  expect(Object.keys(published.staffSummarySchema.shape), 'Published now: replace WaitingLeave').not.toContain('leaveWaiting')
})

it('the absence note queue has no readOnly, so we keep AbsenceNoteQueue and AbsenceNotesSent in kinds/unpublished.ts (edforge PR 2484)', () => {
  expect(Object.keys(published.whatsappQueueSchema.shape), 'Published now: replace both').not.toContain('readOnly')
})

it('messages from the school do not name the student, so we keep SchoolMessage in kinds/unpublished.ts (edforge PR 2497)', () => {
  expect(Object.keys(published.systemInboxItemSchema.shape), 'Published now: replace SchoolMessage').not.toContain('studentId')
})
