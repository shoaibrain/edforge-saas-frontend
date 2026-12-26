/**
 * The sample school's notice board as the approved Notices screens draw it: the people tag and the
 * saved group a notice can go to besides grades and classrooms, and what the server answers when a
 * notice is saved. "Bus 2 riders" counts 38 students today (compose and board both draw it).
 *
 * Not held here: the notices already on the board and their receipts, which belong to the board.
 *
 * Test only: never import this from application code.
 */

import type { NoticeResponseDto, PeopleGroupListDto, PeopleGroupMembersDto, PeopleTagListDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed } from '.'

const SCHOOL = SAMPLE.school.id
const stamp = { createdAt: `${SAMPLE.year.startDate}T15:00:00.000Z`, createdBy: staffNamed('Nathan Lawson').id, updatedAt: `${SAMPLE.year.startDate}T15:00:00.000Z`, version: 1 }

export const BUS_RIDERS_TAG = relatedId(SCHOOL, 'ab000001')
export const BUS_2_GROUP = relatedId(SCHOOL, 'ab000002')
export const BUS_2_GROUP_COUNT = 38

export const sampleTags = (memberCount: number = SAMPLE.counts.riders): PeopleTagListDto => ({
  items: [{ tagId: BUS_RIDERS_TAG, schoolId: SCHOOL, name: 'Bus riders', sensitive: false, status: 'active', memberCount, ...stamp }],
  total: 1,
})

export const sampleGroups = (): PeopleGroupListDto => ({
  items: [{ groupId: BUS_2_GROUP, schoolId: SCHOOL, name: 'Bus 2 riders', kind: 'static', ...stamp }],
  total: 1,
})

export const groupMembers = (asOf: string): PeopleGroupMembersDto => ({ asOf, total: BUS_2_GROUP_COUNT, items: [] })

/** The notice the server keeps for a create or an update, as its response. */
export function savedNotice(body: Record<string, unknown>, at: string, before?: NoticeResponseDto): NoticeResponseDto {
  const publish = body.publish === true || body.action === 'publish'
  return {
    ...(before ?? {}),
    ...(body as Partial<NoticeResponseDto>),
    noticeId: before?.noticeId ?? relatedId(SCHOOL, 'ab000003'),
    schoolId: SCHOOL,
    status: publish ? 'published' : (before?.status ?? 'draft'),
    version: (before?.version ?? 0) + 1,
    createdAt: before?.createdAt ?? at,
    updatedAt: at,
  } as NoticeResponseDto
}

/** The notice the compose screen is drawn on: saved as a draft at 10:46 AM, its words and audience per state. */
export const DRAWN_NOTICE = relatedId(SCHOOL, 'ab000004')
const BUS_2_EARLY = {
  title: 'Bus 2 leaves 15 minutes early on Friday',
  body: 'Because of the road work at Cedar, Bus 2 leaves school at 3:50\u00a0PM on Friday, Feb 12 instead of 4:05\u00a0PM. Please be at your stop 15 minutes early. Tuesday’s times are as usual.',
}
const DRAWN_KINDS = {
  bus: { ...BUS_2_EARLY, audience: 'families', groupIds: [BUS_2_GROUP], expiresAt: '2027-02-17T06:59:00.000Z' },
  scheduled: { ...BUS_2_EARLY, audience: 'families', groupIds: [BUS_2_GROUP], publishAt: '2027-02-12T14:00:00.000Z', expiresAt: '2027-02-17T06:59:00.000Z' },
  tag: { ...BUS_2_EARLY, audience: 'families', tagIds: [BUS_RIDERS_TAG], expiresAt: '2027-02-17T06:59:00.000Z' },
  staff: { title: 'Staff meeting on Friday at 3:00 PM', body: 'In the hall. Winter term exam duties and the proctoring roster.', audience: 'staff', expiresAt: '2027-02-13T06:59:00.000Z' },
} as const

export function drawnNotice(kind: keyof typeof DRAWN_KINDS, over: Partial<NoticeResponseDto> = {}): NoticeResponseDto {
  return {
    noticeId: DRAWN_NOTICE, schoolId: SCHOOL, status: 'draft', requiresAck: true, version: 3,
    createdBy: staffNamed('Nathan Lawson').id, createdAt: '2027-02-10T17:31:00.000Z', updatedAt: '2027-02-10T17:46:00.000Z',
    ...DRAWN_KINDS[kind], ...over,
  } as NoticeResponseDto
}

/** Someone else's edit at 10:41 AM, the conflict state's latest. */
export const CHANGED_BODY = 'Because of the road work at Cedar, Bus 2 leaves school at 3:30\u00a0PM on Friday, Feb 12 instead of 4:05\u00a0PM. Please be at your stop 20 minutes early.'
