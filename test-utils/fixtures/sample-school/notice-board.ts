/**
 * The notices already on the sample school's board and who has read them, as the approved Notice
 * board draws them on Wednesday, Feb 10. Test only: never import this from application code.
 */
import type { NoticeListDto, NoticeReceiptsDto, NoticeResponseDto } from '@aibrains/shared-types'
import { SAMPLE, relatedId, staffNamed } from '.'
import { BUS_2_GROUP } from './notices'

const SCHOOL = SAMPLE.school.id
const author = staffNamed('Nathan Lawson').id
const id = (n: number) => relatedId(SCHOOL, `ab0001${String(n).padStart(2, '0')}`)

function notice(n: number, over: Pick<NoticeResponseDto, 'title' | 'body' | 'audience' | 'status' | 'requiresAck' | 'updatedAt'> & Partial<NoticeResponseDto>): NoticeResponseDto {
  return { noticeId: id(n), schoolId: SCHOOL, version: 2, createdBy: author, createdAt: over.publishAt ?? over.updatedAt, ...over } as NoticeResponseDto
}

export const BOARD_NOTICES: NoticeResponseDto[] = [
  notice(1, { title: 'Bus 2 leaves 15 minutes early on Friday', body: 'Because of the road work at Cedar, Bus 2 leaves school at 3:50\u00a0PM on Friday, Feb 12 instead of 4:05\u00a0PM. Please be at your stop 15 minutes early. Tuesday’s times are as usual.', audience: 'families', audienceStudentCount: 38, groupIds: [BUS_2_GROUP], status: 'published', requiresAck: true, publishAt: '2027-02-10T14:00:00.000Z', updatedAt: '2027-02-10T14:00:00.000Z' }),
  notice(2, { title: 'Staff meeting on Friday at 3:00 PM', body: 'In the hall. Winter term exam duties and the proctoring roster.', audience: 'staff', status: 'published', requiresAck: true, publishAt: '2027-02-10T15:30:00.000Z', updatedAt: '2027-02-10T15:30:00.000Z' }),
  notice(3, { title: 'School closed on Feb 19', body: 'Staff learning day. Buses don’t run that day.', audience: 'school', status: 'published', requiresAck: false, publishAt: '2027-02-09T20:15:00.000Z', updatedAt: '2027-02-09T20:15:00.000Z' }),
  notice(4, { title: 'Winter term exam schedule', body: 'Exams for Grades 6 to 12 run from Friday, Feb 12 to Monday, Feb 22: Grades 9 to 12 from 10:00 AM to 12:30 PM, Grades 6 to 8 from 1:00 to 3:30 PM. Bring the testing ticket every day.', audience: 'families', gradeLevels: ['6', '7', '8', '9', '10', '11', '12'], status: 'published', requiresAck: true, publishAt: '2027-02-12T14:00:00.000Z', updatedAt: '2027-02-09T18:00:00.000Z' }),
  notice(5, { title: 'Winter uniform from Feb 25', body: 'Students may wear the school sweater and track pants from Thursday, Feb 25.', audience: 'families', status: 'draft', requiresAck: false, updatedAt: '2027-02-09T18:00:00.000Z' }),
  notice(6, { title: 'Photo day on Feb 12', body: 'Photo day is on Friday, Feb 12.', audience: 'families', status: 'withdrawn', requiresAck: false, publishAt: '2027-02-05T15:00:00.000Z', updatedAt: '2027-02-09T16:00:00.000Z' }),
]

export const boardList = (): NoticeListDto => ({ items: BOARD_NOTICES })

/** [role, how many read, how many of them acknowledged] by notice. */
const READS: Record<string, ReadonlyArray<readonly [string, number, number]>> = {
  [id(1)]: [['Parent', 27, 19], ['Student', 4, 3]],
  [id(2)]: [['Teacher', 21, 15], ['TenantUser', 5, 4]],
  [id(3)]: [['Parent', 171, 0], ['Student', 18, 0], ['Teacher', 25, 0]],
}

export function boardReceipts(noticeId: string): NoticeReceiptsDto {
  const start = Date.parse(BOARD_NOTICES.find((n) => n.noticeId === noticeId)?.publishAt ?? `${SAMPLE.now.date}T14:00:00.000Z`)
  let i = 0
  const items = (READS[noticeId] ?? []).flatMap(([role, read, acked]) =>
    Array.from({ length: read }, (_, k) => {
      // Most read within the first minutes, the rest through the morning.
      const minute = i < 20 ? 1 + Math.round(i * 1.25) : 26 + (i - 20) * 9
      const readAt = new Date(start + Math.min(minute, 250) * 60_000).toISOString()
      return { userId: relatedId(SCHOOL, `ab1${String(i++).padStart(5, '0')}`), role, readAt, ...(k < acked && { acknowledgedAt: readAt }) }
    }),
  )
  return { noticeId, readCount: items.length, acknowledgedCount: items.filter((r) => r.acknowledgedAt).length, items }
}
