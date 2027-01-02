/**
 * Contracts the backend has built and not published: one copy each, from the
 * edforge PR and commit named above it. They leave this file when
 * `unpublished-types.test.ts` says @aibrains/shared-types has them.
 */
import type {
  CalendarEventDto,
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

/** When someone was last on EdForge, in a word. PR 2430 at 15a7e59e7be9c926ff973c0e6c0f8d80c520ea6e. */
export interface StaffActivity {
  userId: string
  /** The exact time, for leaders and for the person themselves only. */
  lastSeenAt?: string
  /** By the school's calendar day; `earlier` also when they never signed in. Left out until the school uses it, so say nothing. */
  activityBand?: 'now' | 'today' | 'yesterday' | 'earlier'
}

/** PR 2646 at 8849cfdcc0234a7d3acf41cb27d6df8039f1661d. */
export interface FamilyResidentialPass {
  leaveId: string
  status: 'requested' | 'approved' | 'rejected' | 'cancelled' | 'out' | 'returned'
  familyAgreement?: 'waiting' | 'agreed' | 'declined'
  reason: string
  destination?: string
  expectedOut: string
  expectedReturn: string
}
export interface StudentRoom {
  room: { residenceName: string; roomName: string; bed: string; roommates: Array<{ firstName: string; bed: string }> } | null
  passes: FamilyResidentialPass[]
}
export interface FamilyPassRequest {
  expectedOut: string
  expectedReturn: string
  reason: string
  destination?: string
}

/**
 * Cover a class (#2392). The server's contract is published; what's added here is the fields
 * and actions the frontend asked for on #2392 for the drawn sheet. The page reads each field only
 * when the server sends it.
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
}

export type CoverOffers = Omit<CoverOfferListResponseDto, 'items'> & { items: CoverOffer[] }

/** `assign` (asked): a leader gives the period to this person at once (the offer is created taken). */
export type CreateCoverOffer = CreateCoverOfferDto & { assign?: string }

/** `accept`, `withdraw` and `release` are published; `assign` and `remind` are asked. */
export type CoverOfferAction = CoverOfferActionDto | { action: 'remind' } | { action: 'assign'; staffId: string }

/** A family already opened or skipped today. Never a phone number or a chat link. edforge uat, messaging.schema.ts. */
export interface WhatsappDoneItem {
  sendId: string
  party: string
  status: 'opened' | 'skipped'
  at: string
  title?: string
  guardianName?: string
  studentName?: string
  byName?: string
}
