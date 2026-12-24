/**
 * The local copies of contracts @aibrains/shared-types doesn't have yet. When a
 * line fails the package has caught up: import its type and delete our copy.
 */
import { expect, it } from 'vitest'
import * as published from '@aibrains/shared-types'

const names = Object.keys(published)

it('the search types are not published, so we keep ours in useSchoolSearch.ts (edforge PR 2525)', () => {
  expect(names, 'Published now: replace them').not.toContain('globalSearchResponseSchema')
})

// The backend's schemas for these: attendanceFollowUpsResponseSchema and dashboardOverviewFamilyCountSchema.
it.each([
  [/followUps/i, 'AttendanceFollowUps in kinds/attendance.ts (edforge PR 2412)'],
  [/activityBand|presenceSummary|presenceItem/i, 'StaffActivity in kinds/unpublished.ts (edforge PR 2430)'],
  [/dashboardOverview/i, 'familyCount in counts.ts (edforge PR 2407)'],
])('nothing like %s is published, so we keep %s', (name, copy) => {
  expect(names.filter((known) => name.test(known)), `Published now: replace ${copy}`).toEqual([])
})

it.each(['notForCaller', 'switchedOff'])('the approvals inbox has no %s, so we keep InboxCounts in counts.ts (edforge PR 2408)', (list) => {
  expect(Object.keys(published.approvalInboxResponseSchema.shape), 'Published now: replace InboxCounts').not.toContain(list)
})

it.each([
  ['hostelFeePreviewResponseSchema', 'HostelFeePreview'],
  ['myTripSchema', 'MyTrip'],
  ['boardingScansResponseSchema', 'RiderScan, and BoardingScanResult in kinds/transport.ts'],
  ['classTeachersResponseSchema', 'ClassTeachers'],
  ['courseOfferingCopyResponseSchema', 'CopyOfferings and CopiedOfferings'],
  ['duplicateDismissResponseSchema', 'DuplicateGroup'],
  ['INQUIRY_LOST_REASON_CODES', 'LostReason, InquiryRecord, InquiryEntry, PickupToConfirm and the source filter'],
  ['VEHICLE_DOCUMENT_TYPES', 'NewPaperKind'],
  ['EXPIRY_WARN_STAGES', 'ExpiringPaper'],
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
  ['stopTimesResponseSchema', 'Trip, StudentBus, StopEvent, StopEventOutcome, UsualStopTime and RidersLeftOn'],
  ['studentCollectorsResponseSchema', 'Collector and the types after it, and GateRider in kinds/collector.ts'],
  ['attendanceNudgeRequestSchema', 'AttendanceReminder and ReminderOutcome'],
])('%s is not published, so we keep %s in kinds/unpublished.ts', (name, copy) => {
  expect(names, `Published now: replace ${copy}`).not.toContain(name)
})

it('the absence note queue has no readOnly, so we keep AbsenceNoteQueue and AbsenceNotesSent in kinds/unpublished.ts (edforge PR 2484)', () => {
  expect(Object.keys(published.whatsappQueueSchema.shape), 'Published now: replace both').not.toContain('readOnly')
})

it('messages from the school do not name the student, so we keep SchoolMessage in kinds/unpublished.ts (edforge PR 2497)', () => {
  expect(Object.keys(published.systemInboxItemSchema.shape), 'Published now: replace SchoolMessage').not.toContain('studentId')
})
