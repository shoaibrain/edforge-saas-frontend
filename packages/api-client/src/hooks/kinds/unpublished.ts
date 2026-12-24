/**
 * Contracts the backend has built and not published: one copy each, from the
 * edforge PR and commit named above it. They leave this file when
 * `unpublished-types.test.ts` says @aibrains/shared-types has them.
 */
import type {
  AbsenceTextSendDto,
  ApprovalNudgeRequestDto,
  AssignTransportDto,
  BoardingScansDto,
  BusTripDirection,
  CalendarEventDto,
  ClassworkAttachmentDto,
  ClassworkItemType,
  ConversationMemberDto,
  ConversationMessagesDto,
  ConversationPartyDto,
  ConversationSummaryDto,
  DuplicateCandidateGroupDto,
  ExpiringDocumentDto,
  Gender,
  InquiryActivityResponseDto,
  InquiryResponseDto,
  LessonResponseDto,
  MessageAttachmentDto,
  NoticeResponseDto,
  ResidenceOccupancyResponseDto,
  ResidenceRoomResponseDto,
  ResidencyResponseDto,
  RouteStop,
  SaveResidenceRoomDto,
  StartConversationDto,
  SystemInboxItemDto,
  TransportAssignmentResponseDto,
  TransportRiderDto,
  TransportRouteResponseDto,
  TripViewDto,
  WhatsappQueueDto,
} from '@aibrains/shared-types'

/** One hostel fee for one billing period. PR 2446 at 237dc0e433415a4f3736b53f43d0e5948a8d5134. */
export interface HostelFeeLine {
  feeStructureId: string
  feeName: string
  frequency: string
  /** Both days included. */
  period: { start: string; end: string }
  periodDays: number
  coveredDays: number
  /** The days a stay covers, cut to the period. */
  stays: { from: string; to: string }[]
  feeAmount: number
  /** What the invoice bills: `feeAmount - discount`. */
  amount: number
  discount: number
  /** The invoice that already bills this fee for the period. */
  billedOn: { invoiceId: string; invoiceNumber: string } | null
}

export interface HostelFeePreview {
  studentId: string
  academicYear: string
  billingPeriod: string
  currency: string
  /** Empty when no stay touches the period. */
  items: HostelFeeLine[]
  total: number
}

/** A bus the signed-in person drives or rides as its helper. PR 2413 at f55f19e9047ea99b9a5874f228056faa2f3804ee. */
export interface MyTrip {
  routeId: string
  routeName: string
  vehicle: { vehicleId: string; label: string } | null
  crewRole: 'driver' | 'aide'
  stops: RouteStop[]
  riders: {
    studentId: string
    /** The full name for the driver; the first name only for the helper. */
    name: string
    gradeLevel?: string
    /** Absent when there is no photo. */
    photoVersion?: string
    pickupStopId: string
    dropStopId: string
  }[]
  /** The trip being driven, or null. */
  trip: TripViewDto | null
  /** On and off, for the running trip only. */
  rides: { tripId: string; direction: BusTripDirection; studentId: string; boardedAt?: string; droppedAt?: string }[]
}

type Scan = BoardingScansDto['scans'][number]
/** A card scanned, or a tap on the student. PR 2413, same commit. */
export type RiderScan = Scan | (Omit<Scan, 'code'> & { studentId: string })

/** Who is class teacher of what. PR 2410 at 972415f3f7e20e2ca6669be14f4beb6078c26c93. */
export interface ClassTeachers {
  /** Null when no year was asked for and the school has no current one. */
  academicYearId: string | null
  items: { staffId: string; sections: { sectionId: string; sectionName: string; gradeLevel?: string; sectionLetter?: string }[] }[]
}

/** Offering a grade's courses again in another term. PR 2411 at f831d51684bbb05bfb537739e108c6caf7239d77. */
export interface CopyOfferings {
  fromSessionId: string
  toSessionId: string
  gradeLevel: string
}

export interface CopiedOfferings extends CopyOfferings {
  dryRun: boolean
  created: {
    sourceCourseOfferingId: string
    /** Absent on a dry run. */
    courseOfferingId?: string
    courseId: string
    courseCode?: string
    courseName?: string
    localCourseCode?: string
    localCourseTitle?: string
  }[]
  skipped: {
    sourceCourseOfferingId: string
    courseId: string
    courseCode?: string
    reason: 'ALREADY_OFFERED' | 'COURSE_NOT_FOUND' | 'COURSE_INACTIVE' | 'COURSE_ARCHIVED' | 'COURSE_OTHER_YEAR'
  }[]
}

type DuplicateStudent = DuplicateCandidateGroupDto['students'][number]
/** A pair that may be one student, with the class each is in. PR 2450 at 5db1242483b21e104d39098cf07d46faa635d733. */
export type DuplicateGroup = Omit<DuplicateCandidateGroupDto, 'students'> & { students: (DuplicateStudent & { sectionName?: string; gradeLevel?: string })[] }

/** PR 2451 at 1f76398ccc54314861383412721f3c5afbefac1a, with the three below. */
export type LostReason = 'chose_other_school' | 'fees' | 'distance' | 'no_seat' | 'no_response' | 'moved_away' | 'other'
export type InquiryRecord = InquiryResponseDto & { lostReasonCode?: LostReason }
/** A call, visit or note, with who wrote it. Older entries and those from the public form have no name. */
export type InquiryEntry = InquiryActivityResponseDto & { createdByName?: string }
/** True when the guardian came from the inquiry: pickup starts off, and the office confirms who may collect the student. */
export interface PickupToConfirm {
  guardianPickupToConfirm: boolean
}

/** Kinds of school and bus paper. PR 2453 at 65ed684db155ec5ae988f3778e3a43c556d83a73. */
export type NewPaperKind =
  | 'operating_licence'
  | 'affiliation'
  | 'fire_safety'
  | 'building_permit'
  | 'vehicle_registration'
  | 'vehicle_inspection'
  | 'vehicle_insurance'
  | 'vehicle_permit'
  | 'vehicle_other'

/** When a paper runs out. PR 2454 at 6246c727bd0ed78c89da1d8831a3e94e132c3b64. */
export type ExpiringPaper = Omit<ExpiringDocumentDto, 'ownerType'> & {
  ownerType: ExpiringDocumentDto['ownerType'] | 'vehicle'
  /** The staff member, or the school. Absent when the server couldn't look it up. */
  ownerName?: string
  warnStage?: 'expired' | '30' | '60' | 'later'
}

/** A class's lessons as an ordered plan. PR 2447 at da30c0652338eb2c6096f66caf7df16cb0a6e416. */
export interface LessonCounts {
  planned: number
  taught: number
  slipped: number
  lastTaughtOn?: string
}

export interface LessonPlan {
  sectionId: string
  courseId?: string
  courseName?: string
  /** Sent back to reorder. */
  version: number
  /** The school's day `slipped` is judged on. */
  today: string
  nextLessonId?: string
  topics: (LessonResponseDto & {
    state: 'taught' | 'next' | 'slipped' | 'planned'
    /** Late and not taught, which the `next` one can be too. */
    slipped: boolean
  })[]
  summary: LessonCounts
}

export interface LessonCoverageRow extends LessonCounts {
  sectionId: string
  sectionNumber?: string
  sectionName?: string
  gradeLevel?: string
  courseId?: string
  courseName?: string
  /** The class holds more lessons than the server reads, so its counts are at least these. */
  truncated?: boolean
}
/** A page of classes, as sent. */
export interface LessonCoverage {
  sections: LessonCoverageRow[]
  nextCursor?: string
}

/** The class page's posts and their comments. PR 2448 at 56baa6cdf790e391f022ccccd30202fbf51ff3c5. */
export type PostKind = 'classwork' | 'notice' | 'diary'
export interface ClassPost {
  kind: PostKind
  /** The classwork's id, the notice's id, or the diary note's date. */
  postId: string
  postedAt: string
  authorId: string
  title?: string
  text?: string
  classwork?: { type: ClassworkItemType; dueDate?: string; possiblePoints?: number; topicName?: string; attachments?: ClassworkAttachmentDto[] }
  notice?: { requiresAck: boolean }
  diary?: { date: string; homework?: string }
  commentsOpen: boolean
  canComment: boolean
  commentCount: number
}

export interface PostComment {
  commentId: string
  text: string
  authorId: string
  authorName?: string
  authorRole?: string
  createdAt: string
  /** The person reading wrote it, so they may delete it. */
  mine: boolean
  /** Sent to school leaders only. */
  hidden?: boolean
}

/** PR 2460 at 629197284d92b3440d12117ffda9355f912d2975. */
export type AttendanceReminder = Pick<ApprovalNudgeRequestDto, 'sectionIds'> & { date: string }
export type ReminderOutcome =
  | { sectionId: string; status: 'queued' | 'duplicate' | 'disabled'; date?: string; teacherId?: string; marksLeft?: number }
  | { sectionId: string; status: 'skipped'; why: 'no_marks_left' | 'no_teacher' | 'not_found' | 'not_due' | 'already_taken' }

/** PR 2465 at 828599b9c004ff72a7ccb86d5a3757125bf89b24. */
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
}
export interface DayEvents {
  schoolId: string
  date: string
  items: DayEvent[]
}

/** Someone a notice was meant for. PR 2479 at a83690ff95af3ed419bf0ff16dc65aa60c935aa0, with the two below. */
export interface NoticePerson {
  party: string
  kind: 'guardian' | 'student' | 'staff'
  name: string
  /** For a family: the students who bring this person in. */
  students?: { studentId: string; name: string }[]
  /** For staff: their role at the school. */
  role?: string
}

export interface NoticeReaders {
  noticeId: string
  audience: NoticeResponseDto['audience']
  requiresAck: boolean
  audienceCount: number
  readCount: number
  notReadCount: number
  acknowledgedCount: number
  read: (NoticePerson & { readAt: string; acknowledgedAt?: string })[]
  notRead: NoticePerson[]
  /** Read by people it was not meant for, such as a leader looking at it. In none of the counts above. */
  otherReadCount: number
  /** Today's reminder, once it has gone out. */
  remindedToday?: { date: string; at: string; count: number }
  /** The staff list could not be read in full, so the counts may be short. */
  partial?: boolean
}

/** `nobody`: everyone has read it. `disabled`: messages from the school are off. */
export interface NoticeReminded {
  status: 'sent' | 'already_sent' | 'nobody' | 'disabled'
  date: string
  count: number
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

/**
 * Who in the office has a family's conversation, and whether it is closed. Only office staff get it.
 * PR 2477 at b9b66cab6de9837ef6724c88bef18786ab9c84a6.
 */
export interface OfficeDesk {
  state: 'open' | 'closed'
  assignee?: Pick<ConversationMemberDto, 'party' | 'label'>
  assignedBy?: ConversationPartyDto
  assignedAt?: string
  closedAt?: string
  closedBy?: ConversationPartyDto
  version: number
}
export type Conversation = ConversationSummaryDto & {
  office?: OfficeDesk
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

/** A file on a message. PR 2482 at c9a6e1ed6e86ba9c54b408f5a4523b4e0c9d5e13, with the two below. */
export type MessageFile = MessageAttachmentDto & {
  /** The server makes a small copy once the file is found safe. */
  thumbnail?: boolean
}
export interface MessageThumbnail {
  attachmentId: string
  scan: 'pending' | 'clean' | 'rejected'
  thumbnailUrl?: string
}
/** `attachmentIds`: up to three files, each from `useUploadMessageFile` with no conversation. */
export type FirstMessage = Omit<StartConversationDto, 'schoolId'> & { attachmentIds?: string[] }

type MessageRow = ConversationMessagesDto['items'][number]
export type ConversationPage = Omit<ConversationMessagesDto, 'items'> & {
  /** `event` marks a line EdForge wrote, such as someone leaving the group (PR 2496). */
  items: (Omit<MessageRow, 'attachments'> & { attachments?: MessageFile[]; event?: 'left' })[]
  office?: OfficeDesk
}

/** The queue. `readOnly` for someone who may look and not send: no family has a `link`. PR 2484 at c87426ea00ac02f13b62e2b7158fdbf5a6492a0c. */
export type AbsenceNoteQueue = WhatsappQueueDto & { readOnly?: boolean }

type AbsenceOutcome = AbsenceTextSendDto['recipients'][number]
/** One round of notes, with a reason added in PR 2484: the day's attendance for that student isn't finished. */
export type AbsenceNotesSent = Omit<AbsenceTextSendDto, 'recipients'> & { recipients: (Omit<AbsenceOutcome, 'reason'> & { reason?: AbsenceOutcome['reason'] | 'register_not_final' })[] }

/**
 * Cover a class (#2392): edforge PR 2461 at 3f0e2226480a20c5417048dc94aaca177bf97949,
 * packages/shared-types/src/schemas/academics/cover-offer.schema.ts. The fields marked
 * "asked" are the frontend's asks on #2392 for the drawn sheet (release 2); the page reads
 * each only when the server sends it.
 */
export type CoverSignInSource = 'read' | 'not_kept' | 'not_marked' | 'unavailable'

export interface CoverFreeStaff {
  staffId: string
  name: string | null
  /** The day's staff attendance; null when sign-in was not checked. */
  attendance: 'present' | 'late' | 'half_day' | null
  periodsToday: number
  /** Asked: the end of the person's free run that day (HH:mm). */
  freeUntil?: string | null
  /** Asked: how the person knows the class: teaches this class, or this grade. */
  knows?: 'section' | 'grade' | null
  /** Asked: what they teach that makes them know it ("Grade 6 A Science", "Grade 6 Music"). */
  teaches?: string | null
  /** Asked: their main subject, for everyone else ("History"). */
  subject?: string | null
}

export interface CoverPeriod {
  sectionId: string
  sectionName: string
  classPeriodId: string
  periodName: string | null
  startTime: string | null
  endTime: string | null
}

export interface CoverFree {
  schoolId: string
  date: string
  period: CoverPeriod & {
    /** Asked: the class's teacher that day, and (leaders who assign cover only) whether they have signed in. */
    teacher?: { staffId: string; name: string | null } | null
    teacherSignedIn?: boolean | null
    /** Asked: the period whose attendance was last taken for the class today, or null. */
    attendanceTakenIn?: string | null
  }
  signIn: CoverSignInSource
  /** In the server's order: who knows the class first (asked). */
  free: CoverFreeStaff[]
}

export type CoverOfferStatus = 'open' | 'taken' | 'withdrawn'

export interface CoverOffer extends CoverPeriod {
  offerId: string
  schoolId: string
  date: string
  absentStaffId: string | null
  offeredTo: { staffId: string; name: string | null }[]
  status: CoverOfferStatus
  substitute: { staffId: string; name: string | null; acceptedAt: string } | null
  offeredAt: string
  withdrawnAt: string | null
  /** Asked: the last time the ask went out again. */
  remindedAt?: string | null
  version: number
}

export interface CoverOffers {
  schoolId: string
  date: string
  items: CoverOffer[]
}

export interface CreateCoverOffer {
  schoolId: string
  date?: string
  sectionId: string
  classPeriodId: string
  staffIds: string[]
  /** Asked: a leader gives the period to this person at once (the offer is created taken). */
  assign?: string
}

/** `accept` and `withdraw` are in PR 2461; `assign`, `release` and `remind` are asked. */
export type CoverOfferAction = { action: 'accept' | 'withdraw' | 'release' | 'remind' } | { action: 'assign'; staffId: string }

/** Where a room sits, who it suits and why it is out of use. PR 2474 at efa59d9765a400fb9ee301296e2ba9c02747632b, with the four below. */
export interface RoomFacts {
  floor?: string
  /** Its place along the corridor: which side, and the order from the stairs or entrance. */
  position?: { side?: 'left' | 'right'; order: number }
  /** Grade levels are the school's own codes. A bed given to someone else is a warning, never a refusal. */
  suits?: { gender?: Gender; gradeLevels?: string[] }
  /** `until` is only shown: the room takes beds again when it is saved as available, never by itself. */
  outOfUse?: { reason: string; until?: string }
}
export type ResidenceRoom = ResidenceRoomResponseDto & RoomFacts
export type ResidenceRooms = Omit<ResidenceOccupancyResponseDto, 'rooms'> & { rooms: ResidenceRoom[] }
/** Null clears a fact, and one left out keeps what the room has. */
export type RoomToSave = SaveResidenceRoomDto & { [Fact in keyof RoomFacts]?: RoomFacts[Fact] | null }
/** A bed given although the student doesn't meet the room's rule, or their gender or grade couldn't be read to judge it. */
export type Stay = ResidencyResponseDto & { warnings?: { code: 'ROOM_RULE_MISMATCH' | 'ROOM_RULE_UNKNOWN'; meta: { rule: 'gender' | 'gradeLevel' } }[] }

/** The ways and weekdays a student rides. PR 2475 at 60b2546d4b1ac4e7b7b07d6419e883b114f9efc5, with the four below. */
export interface RiderPlan {
  /** Left out means both ways. */
  directions?: BusTripDirection[]
  /** 0 Sunday to 6 Saturday. Left out means every day. */
  days?: number[]
}
export type PutOnRoute = AssignTransportDto & RiderPlan
export type StudentRoute = TransportAssignmentResponseDto & RiderPlan
export type RouteRider = TransportRiderDto & RiderPlan
/** Everyone assigned, by way and by weekday (Sunday first). Free seats on a day are the bus's seats less that day's count. */
export type BusRoute = TransportRouteResponseDto & { ridersByDirection?: Record<BusTripDirection, number>; ridersByDay?: Record<BusTripDirection, number[]> }

/** When someone was last on EdForge, in a word. PR 2430 at 15a7e59e7be9c926ff973c0e6c0f8d80c520ea6e. */
export interface StaffActivity {
  userId: string
  /** The exact time, for leaders and for the person themselves only. */
  lastSeenAt?: string
  /** By the school's calendar day; `earlier` also when they never signed in. Left out until the school uses it, so say nothing. */
  activityBand?: 'now' | 'today' | 'yesterday' | 'earlier'
}
