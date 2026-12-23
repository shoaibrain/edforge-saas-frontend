/**
 * School notices (acadNotices): leaders and office staff write and publish
 * them; families, students and staff read the ones meant for them and, where
 * asked, tell the school they have read one. Who has read a notice is for the
 * staff who manage notices only, never a family (PC-1). An edit names the
 * version it read, and a stale one is refused (409).
 * Shapes: @aibrains/shared-types 0.127.0 `notice.schema`.
 */
import type { CreateNoticeDto, NoticeListDto, NoticeReceiptsDto, NoticeResponseDto, UpdateNoticeDto } from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost, type RoleContext } from '../index'

export type Notice = NoticeResponseDto
export type NoticePage = NoticeListDto
export type NoticeReceipts = NoticeReceiptsDto
export type NoticeView = 'mine' | 'manage'

export const noticeKeys = {
  all: ['notices'] as const,
  list: (schoolId: string, role: RoleContext, view: NoticeView) => ['notices', 'list', schoolId, role, view] as const,
  one: (schoolId: string, role: RoleContext, noticeId: string) => ['notices', 'one', schoolId, role, noticeId] as const,
  receipts: (schoolId: string, noticeId: string) => ['notices', 'receipts', schoolId, noticeId] as const,
}

const as = (roleContext: RoleContext) => ({ meta: { roleContext } })
const STAFF = as('Staff')
const enc = encodeURIComponent
const path = (noticeId?: string) => `/academics/notices${noticeId ? `/${enc(noticeId)}` : ''}`
const school = (schoolId: string) => `?schoolId=${enc(schoolId)}`

/** `mine`: the notices meant for the caller. `manage`: every notice, drafts and withdrawn ones too (managers only). */
export function listNotices(schoolId: string, role: RoleContext, view: NoticeView = 'mine'): Promise<NoticePage> {
  return apiGet<NoticePage>(path(), { schoolId, view }, as(role))
}

export function getNotice(schoolId: string, role: RoleContext, noticeId: string): Promise<Notice> {
  return apiGet<Notice>(path(noticeId), { schoolId }, as(role))
}

export function createNotice(schoolId: string, body: CreateNoticeDto): Promise<Notice> {
  return apiPost<Notice, CreateNoticeDto>(`${path()}${school(schoolId)}`, body, STAFF)
}

export function updateNotice(schoolId: string, noticeId: string, body: UpdateNoticeDto): Promise<Notice> {
  return apiPatch<Notice, UpdateNoticeDto>(`${path(noticeId)}${school(schoolId)}`, body, STAFF)
}

/** "Tell the school I've read it". The first read and acknowledge times are kept, never overwritten. */
export function acknowledgeNotice(schoolId: string, role: RoleContext, noticeId: string): Promise<Notice> {
  return apiPost<Notice>(`${path(noticeId)}/acknowledge${school(schoolId)}`, undefined, as(role))
}

/** Who has read it, by person and count. Staff who manage notices only. */
export function getNoticeReceipts(schoolId: string, noticeId: string): Promise<NoticeReceipts> {
  return apiGet<NoticeReceipts>(`${path(noticeId)}/receipts`, { schoolId }, STAFF)
}
