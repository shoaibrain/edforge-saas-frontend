/**
 * Notice and form: what the school tells people, and what it asks families to
 * answer. A reader's list is `mine`; `manage` adds drafts and withdrawn ones
 * and is for leaders and office staff.
 */
import type {
  CreateGuardianFormDto,
  CreateNoticeDto,
  GuardianFormListDto,
  GuardianFormRemindResultDto,
  GuardianFormResponseDto,
  GuardianFormResponsesListDto,
  GuardianFormStudentResponseDto,
  NoticeListDto,
  NoticeReadersDto,
  NoticeReceiptsDto,
  NoticeRemindResultDto,
  NoticeResponseDto,
  SubmitGuardianFormResponseDto,
  UpdateGuardianFormDto,
  UpdateNoticeDto,
} from '@aibrains/shared-types'
import type { RoleContext } from '../../index'
import { apiGet, apiPatch, apiPost, apiPut } from '../../index'
import { asStaff, given, metaFor, seg, useKindPages, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

/** `nobody`: everyone has read it. `disabled`: messages from the school are off. */
export type NoticeReminded = NoticeRemindResultDto
/** A form's reminder, counted in guardians. */
export type FormReminded = GuardianFormRemindResultDto

const NOTICES = '/academics/notices'
const FORMS = '/academics/forms'

export const noticeKeys = {
  list: (schoolId: Id, view: 'mine' | 'manage', role?: RoleContext) => ['notices', schoolId, 'list', view, role ?? null] as const,
  record: (schoolId: Id, noticeId: Id, role?: RoleContext) => ['notices', schoolId, 'notice', noticeId, role ?? null] as const,
  receipts: (schoolId: Id, noticeId: Id) => ['notices', schoolId, 'receipts', noticeId] as const,
  readers: (schoolId: Id, noticeId: Id) => ['notices', schoolId, 'readers', noticeId] as const,
}

export const formKeys = {
  list: (schoolId: Id, from: string | undefined, role?: RoleContext) => ['forms', schoolId, 'list', from ?? null, role ?? null] as const,
  record: (schoolId: Id, formId: Id, role?: RoleContext) => ['forms', schoolId, 'form', formId, role ?? null] as const,
  responses: (schoolId: Id, formId: Id, state: 'answered' | 'missing') => ['forms', schoolId, 'responses', formId, state] as const,
  response: (schoolId: Id, formId: Id, studentId: Id, role?: RoleContext) => ['forms', schoolId, 'response', formId, studentId, role ?? null] as const,
}

export function useNotices(schoolId: Id, { view = 'mine', canRead, role }: Access & { view?: 'mine' | 'manage' } = {}) {
  return useKindRead({
    queryKey: noticeKeys.list(schoolId, view, role),
    fetch: () => apiGet<NoticeListDto>(NOTICES, { schoolId, view }, metaFor(role)),
    ready: !!schoolId, feature: 'acadNotices', canRead,
  })
}

/** One notice. The server records that the person has read it. */
export function useNotice(schoolId: Id, noticeId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: noticeKeys.record(schoolId, noticeId, role),
    fetch: () => apiGet<NoticeResponseDto>(`${NOTICES}/${seg(noticeId ?? '')}`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!noticeId, feature: 'acadNotices', canRead,
  })
}

/** Who has read a notice, by user id only. `useNoticeReaders` has names and who has not read it. */
export function useNoticeReceipts(schoolId: Id, noticeId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: noticeKeys.receipts(schoolId, noticeId),
    fetch: () => apiGet<NoticeReceiptsDto>(`${NOTICES}/${seg(noticeId ?? '')}/receipts`, { schoolId }, asStaff),
    ready: !!schoolId && !!noticeId, feature: 'acadNotices', canRead,
  })
}

/**
 * Who has read a notice and who has not, by name. Staff only: a leader or the
 * office for any notice, a teacher for their own classes' notices.
 */
export function useNoticeReaders(schoolId: Id, noticeId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: noticeKeys.readers(schoolId, noticeId),
    fetch: () => apiGet<NoticeReadersDto>(`${NOTICES}/${seg(noticeId ?? '')}/readers`, { schoolId }, asStaff),
    ready: !!schoolId && !!noticeId, feature: 'acadNotices', canRead, awaitsRelease: true,
  })
}

/** Reminds everyone who has not read a notice, once a school day at most. Offer it only while `useNoticeReaders` is ready. */
export function useRemindNotice(schoolId: Id) {
  return useKindWrite((noticeId: string) => apiPost<NoticeReminded>(withSchool(`${NOTICES}/${seg(noticeId)}/remind`, schoolId ?? ''), undefined, asStaff), noticesOf(schoolId))
}

const noticesOf = (schoolId: Id) => [['notices', schoolId]]

export function useCreateNotice(schoolId: Id) {
  return useKindWrite((body: CreateNoticeDto) => apiPost<NoticeResponseDto>(withSchool(NOTICES, schoolId ?? ''), body, asStaff), noticesOf(schoolId))
}

/** Edits, publishes or withdraws a notice. */
export function useUpdateNotice(schoolId: Id, noticeId: Id) {
  return useKindWrite((body: UpdateNoticeDto) => apiPatch<NoticeResponseDto>(withSchool(`${NOTICES}/${seg(noticeId ?? '')}`, schoolId ?? ''), body, asStaff), noticesOf(schoolId))
}

/** As useUpdateNotice, for a page whose notice gets its id with the first save. */
export function useSaveNotice(schoolId: Id) {
  return useKindWrite(({ noticeId, ...body }: UpdateNoticeDto & { noticeId: string }) => apiPatch<NoticeResponseDto>(withSchool(`${NOTICES}/${seg(noticeId)}`, schoolId ?? ''), body, asStaff), noticesOf(schoolId))
}

export function useAcknowledgeNotice(schoolId: Id, role?: RoleContext) {
  return useKindWrite((noticeId: string) => apiPost<NoticeResponseDto>(withSchool(`${NOTICES}/${seg(noticeId)}/acknowledge`, schoolId ?? ''), undefined, metaFor(role)), noticesOf(schoolId))
}

// ── Forms ───────────────────────────────────────────────────────────────────

/** Forms due from `from` on. A parent gets their children's, each with when it was sent. */
export function useForms(schoolId: Id, { from, canRead, role }: Access & { from?: string } = {}) {
  return useKindRead({
    queryKey: formKeys.list(schoolId, from, role),
    fetch: () => apiGet<GuardianFormListDto>(FORMS, { schoolId, ...(from ? { from } : {}) }, metaFor(role)),
    ready: !!schoolId, feature: 'acadGuardianForms', canRead,
  })
}

export function useForm(schoolId: Id, formId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: formKeys.record(schoolId, formId, role),
    fetch: () => apiGet<GuardianFormResponseDto>(`${FORMS}/${seg(formId ?? '')}`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!formId, feature: 'acadGuardianForms', canRead,
  })
}

const responsesPage = (schoolId: Id, formId: Id, state: 'answered' | 'missing', cursor: string | undefined) =>
  apiGet<GuardianFormResponsesListDto>(`${FORMS}/${seg(formId ?? '')}/responses`, given({ schoolId, state, cursor }), asStaff)

/** The answers that came back, one row for each child. */
export function useFormAnswers(schoolId: Id, formId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: formKeys.responses(schoolId, formId, 'answered'),
    fetch: async (cursor) => {
      const page = await responsesPage(schoolId, formId, 'answered', cursor)
      return { items: page.items ?? [], hasMore: !!page.nextCursor, lastEvaluatedKey: page.nextCursor }
    },
    ready: !!schoolId && !!formId, feature: 'acadGuardianForms', canRead,
  })
}

/** The students whose family has not answered, by id. `total` counts all of them. */
export function useFormUnanswered(schoolId: Id, formId: Id, { canRead }: Access = {}) {
  return useKindPages({
    queryKey: formKeys.responses(schoolId, formId, 'missing'),
    fetch: async (cursor) => {
      const page = await responsesPage(schoolId, formId, 'missing', cursor)
      return { items: page.missingStudentIds ?? [], hasMore: !!page.nextCursor, lastEvaluatedKey: page.nextCursor, total: page.missingTotal }
    },
    ready: !!schoolId && !!formId, feature: 'acadGuardianForms', canRead,
  })
}

/** One child's answers. `missing` means nothing has been sent for them. */
export function useFormResponse(schoolId: Id, formId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: formKeys.response(schoolId, formId, studentId, role),
    fetch: () => apiGet<GuardianFormStudentResponseDto>(`${FORMS}/${seg(formId ?? '')}/responses/${seg(studentId ?? '')}`, { schoolId }, metaFor(role)),
    ready: !!schoolId && !!formId && !!studentId, feature: 'acadGuardianForms', canRead,
  })
}

const formsOf = (schoolId: Id) => [['forms', schoolId], ['approvals-inbox', schoolId]]

export function useCreateForm(schoolId: Id) {
  return useKindWrite((body: CreateGuardianFormDto) => apiPost<GuardianFormResponseDto>(withSchool(FORMS, schoolId ?? ''), body, asStaff), formsOf(schoolId))
}

/** Edits, publishes or closes a form. */
export function useUpdateForm(schoolId: Id, formId: Id) {
  return useKindWrite((body: UpdateGuardianFormDto) => apiPatch<GuardianFormResponseDto>(withSchool(`${FORMS}/${seg(formId ?? '')}`, schoolId ?? ''), body, asStaff), formsOf(schoolId))
}

/** A family's answers for one child. `version` is the last one's when changing it. */
export function useSendForm(schoolId: Id, formId: Id, studentId: Id, role?: RoleContext) {
  return useKindWrite(
    (body: SubmitGuardianFormResponseDto) =>
      apiPut<GuardianFormStudentResponseDto>(withSchool(`${FORMS}/${seg(formId ?? '')}/responses/${seg(studentId ?? '')}`, schoolId ?? ''), body, metaFor(role)),
    formsOf(schoolId),
  )
}

/** Reminds the families who haven't answered an open form, each once a school day at most. */
export function useRemindForm(schoolId: Id) {
  return useKindWrite((formId: string) => apiPost<FormReminded>(withSchool(`${FORMS}/${seg(formId)}/remind`, schoolId ?? ''), undefined, asStaff), formsOf(schoolId))
}
