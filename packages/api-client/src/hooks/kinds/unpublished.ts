/**
 * Contracts the backend has built and not published: one copy each, from the
 * edforge PR and commit named above it. They leave this file when
 * `unpublished-types.test.ts` says @aibrains/shared-types has them.
 */
import type {
  CalendarEventDto,
  ConversationMessagesDto,
  ConversationPartyDto,
  ConversationSummaryDto,
  NoticeRemindResultDto,
  SystemInboxItemDto,
  CoverFreeResponseDto,
  CoverFreeStaffDto,
  CoverOfferActionDto,
  CoverOfferListResponseDto,
  CoverOfferResponseDto,
  CoverPeriodDto,
  CreateCoverOfferDto,
} from '@aibrains/shared-types'

/** The events shapes are the server's own at edforge 4491d2290e1f9952d92aacd8deabe47d996e72b8 (release 2). */
export interface DayEventDetail {
  location?: string
  responsibleStaffIds?: string[]
  expectedHeadcount?: number
}
export interface DayEvent extends DayEventDetail, Pick<CalendarEventDto, 'description' | 'isAllDay' | 'startTime' | 'endTime' | 'audience' | 'category' | 'gradeLevelScope'> {
  /** Stays the same when the day is saved again, unless the event's type or description changes. */
  eventKey: string
  eventType: CalendarEventDto['eventType']
  blockId?: string
  blockName?: string
  changeStamp: string
  changedAt?: string
  seenByMe: boolean
  /** Sent only to leaders and the staff who run the event. Absent is not zero. */
  unseenCount?: number
  unseenStaffIds?: string[]
  /** Staff whose record couldn't be read just now: neither seen nor unseen. */
  unknownCount?: number
  unknownStaffIds?: string[]
  /** `name` is absent when the record couldn't be read. */
  responsibleStaff?: { staffId: string; name?: string }[]
  /** On an event someone added, with its notes, which families never get. */
  kind?: AddedEventKind
  notes?: string
  addedByMe?: boolean
}
export interface DayEvents {
  schoolId: string
  date: string
  items: DayEvent[]
}
export interface RangeEvents {
  schoolId: string
  from: string
  to: string
  items: (DayEvent & { date: string })[]
}
export type AddedEventKind = 'school' | 'club' | 'drill' | 'deadline' | 'staff_meeting' | 'fees'
/** A staff meeting is for `staff` only, a fee date for the `whole_school`, and a timed event needs both times. */
export interface AddCalendarEvent {
  kind: AddedEventKind
  title: string
  date: string
  isAllDay: boolean
  /** HH:mm, on a timed event only. */
  startTime?: string
  endTime?: string
  location?: string
  notes?: string
  audience: 'whole_school' | 'staff'
}

export interface RangeEvents {
  schoolId: string
  from: string
  to: string
  items: (DayEvent & { date: string })[]
}

/** `nobody`: everyone has read it. `disabled`: messages from the school are off. */
export type NoticeReminded = NoticeRemindResultDto & {
  /** Reminded just now, and left out because today's reminder already reached them. PR 2495, below. */
  sent?: number
  skipped?: number
}

/** A form's reminder, counted in guardians. PR 2495 at 571dbfb6160104fd94541e8ecca7be71f2df6432. */
export interface FormReminded {
  /** `nobody`: there is no guardian to remind. */
  status: NoticeReminded['status']
  date: string
  /** Students with no answer yet. */
  missingTotal: number
  sent: number
  skipped: number
  /** Students with no answer and no guardian who signs in: someone has to call them. */
  unreachable: number
}

export type Conversation = ConversationSummaryDto & {
  /** No alerts for this person; new messages still count as unread. PR 2496 at 9cf7864b519d82da83ef6194a5419fa0d6ff678e. */
  muted?: boolean
}

/** Someone the person may write to. PR 2502 at 94988f028de6f0013a2a9cb3d0fec999b1d9f843. */
export interface Recipient {
  party: ConversationPartyDto
  kind: ConversationPartyDto['kind']
  name: string
  /** A staff member's role. */
  role?: string
  /** The child it would be about: send `about.studentId` as `studentId`. */
  about?: { studentId: string; name: string }
  photoUrl?: string
}

/** A message from the school itself. PR 2497 at 989dc4ec623f48607b72afe7b3c00f3aa6156857 adds the student it is about. */
export type SchoolMessage = SystemInboxItemDto & { studentId?: string; studentFirstName?: string }

/** Whether families are told of an absence without anyone sending it. PR 2506 at 83b75af72a787655978c40166ed4fcf10f2a4216. */
export interface AbsenceAutoNotice {
  schoolId: string
  /** False: the school can't turn it on yet. */
  available: boolean
  /** Say when parents hear only while this is true. */
  enabled: boolean
  /** The school's own time, HH:MM on a 24-hour clock. */
  sendAt: string
  updatedAt?: string
  updatedBy?: string
}

export type ConversationPage = Omit<ConversationMessagesDto, 'items'> & {
  /** `event` marks a line EdForge wrote, such as someone leaving the group (PR 2496). */
  items: (ConversationMessagesDto['items'][number] & { event?: 'left' })[]
}

/** When someone was last on EdForge, in a word. PR 2430 at 15a7e59e7be9c926ff973c0e6c0f8d80c520ea6e. */
export interface StaffActivity {
  userId: string
  /** The exact time, for leaders and for the person themselves only. */
  lastSeenAt?: string
  /** By the school's calendar day; `earlier` also when they never signed in. Left out until the school uses it, so say nothing. */
  activityBand?: 'now' | 'today' | 'yesterday' | 'earlier'
}

/** Asked of the backend for release 3: on `GET /staff/summary`, the school's staff leave requests still pending. Left out when they couldn't be read. */
export interface WaitingLeave {
  leaveWaiting?: number
}

/**
 * Cover a class (#2392). The contract of edforge PR 2461 is published; what's added here is
 * `release` (edforge PR 2582, release 4) and the fields the frontend asked for on #2392 for the
 * drawn sheet. The page reads each of those only when the server sends it.
 */
export type { CoverOfferStatus, CoverSignInSource } from '@aibrains/shared-types'

export type CoverFreeStaff = CoverFreeStaffDto & {
  /** Asked: the end of the person's free run that day (HH:mm). */
  freeUntil?: string | null
  /** Asked: how the person knows the class: teaches this class, or this grade. */
  knows?: 'section' | 'grade' | null
  /** Asked: what they teach that makes them know it ("Grade 6 A Science", "Grade 6 Music"). */
  teaches?: string | null
  /** Asked: their main subject, for everyone else ("History"). */
  subject?: string | null
}

export type CoverPeriod = CoverPeriodDto

export type CoverFree = Omit<CoverFreeResponseDto, 'period' | 'free'> & {
  period: CoverPeriod & {
    /** Asked: the class's teacher that day, and (leaders who assign cover only) whether they have signed in. */
    teacher?: { staffId: string; name: string | null } | null
    teacherSignedIn?: boolean | null
    /** Asked: the period whose attendance was last taken for the class today, or null. */
    attendanceTakenIn?: string | null
  }
  /** In the server's order: who knows the class first (asked). */
  free: CoverFreeStaff[]
}

export type CoverOffer = CoverOfferResponseDto & {
  /** Asked: the last time the ask went out again. */
  remindedAt?: string | null
  /** The accepted cover that was cancelled (PR 2582); the offer then reads `withdrawn`. */
  released?: { staffId: string; name: string | null; acceptedAt: string; releasedAt: string } | null
  /** `release` only: whether the message to the substitute was queued. */
  substituteNotified?: boolean
}

export type CoverOffers = Omit<CoverOfferListResponseDto, 'items'> & { items: CoverOffer[] }

/** `assign` (asked): a leader gives the period to this person at once (the offer is created taken). */
export type CreateCoverOffer = CreateCoverOfferDto & { assign?: string }

/** `accept` and `withdraw` are published, `release` is in PR 2582, `assign` and `remind` are asked. */
export type CoverOfferAction = CoverOfferActionDto | { action: 'remind' } | { action: 'release'; version?: number } | { action: 'assign'; staffId: string }
