/** Inquiry: a family asking about a place, from the first call to admission. */
import type {
  AddInquiryActivityDto,
  AdmitInquiryDto,
  AdmitInquiryResponseDto,
  CreateInquiryDto,
  InquiryActivityResponseDto,
  InquiryListQueryDto,
  InquiryListResponseDto,
  InquiryResponseDto,
  InquirySource,
  InquirySummaryResponseDto,
  UpdateInquiryDto,
} from '@aibrains/shared-types'
import { apiGet, apiPatch, apiPost } from '../../index'
import { asStaff, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import type { InquiryEntry, InquiryRecord, LostReason, PickupToConfirm } from './unpublished'

const BASE = '/academics/inquiries'
/** The server refuses `source` until its next release, so offer that filter only then. */
export type InquiryFilter = Omit<InquiryListQueryDto, 'schoolId'> & { source?: InquirySource }

export const inquiryKeys = {
  list: (schoolId: Id, filter: InquiryFilter) => ['inquiries', schoolId, 'list', filter] as const,
  summary: (schoolId: Id) => ['inquiries', schoolId, 'summary'] as const,
  record: (schoolId: Id, inquiryId: Id) => ['inquiries', schoolId, 'inquiry', inquiryId] as const,
  activities: (schoolId: Id, inquiryId: Id) => ['inquiries', schoolId, 'inquiry', inquiryId, 'activities'] as const,
}

const touched = (schoolId: Id) => [['inquiries', schoolId]]

export function useInquiries(schoolId: Id, filter: InquiryFilter = {}, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: inquiryKeys.list(schoolId, filter),
    fetch: () => apiGet<InquiryListResponseDto>(BASE, { ...filter, schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadInquiries', canRead,
  })
}

export function useInquirySummary(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: inquiryKeys.summary(schoolId),
    fetch: () => apiGet<InquirySummaryResponseDto>(`${BASE}/summary`, { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadInquiries', canRead,
  })
}

export function useInquiry(schoolId: Id, inquiryId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: inquiryKeys.record(schoolId, inquiryId),
    fetch: () => apiGet<InquiryRecord>(`${BASE}/${seg(inquiryId ?? '')}`, { schoolId }, asStaff),
    ready: !!schoolId && !!inquiryId, feature: 'acadInquiries', canRead,
  })
}

/** Calls, visits and notes on an inquiry. */
export function useInquiryActivities(schoolId: Id, inquiryId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: inquiryKeys.activities(schoolId, inquiryId),
    fetch: () => apiGet<{ items: InquiryEntry[] }>(`${BASE}/${seg(inquiryId ?? '')}/activities`, { schoolId }, asStaff),
    ready: !!schoolId && !!inquiryId, feature: 'acadInquiries', canRead,
  })
}

export function useCreateInquiry(schoolId: Id) {
  return useKindWrite((body: Omit<CreateInquiryDto, 'schoolId'>) => apiPost<InquiryResponseDto>(BASE, { ...body, schoolId }, asStaff), touched(schoolId))
}

/**
 * Changes the stage or the details. Closing one is stage `lost` with a picked reason, a note or both; with neither,
 * the server's error names `lostReasonCode`. It refuses `lostReasonCode` until its next release.
 */
export function useUpdateInquiry(schoolId: Id, inquiryId: Id) {
  return useKindWrite((body: UpdateInquiryDto & { lostReasonCode?: LostReason }) => apiPatch<InquiryRecord>(withSchool(`${BASE}/${seg(inquiryId ?? '')}`, schoolId ?? ''), body, asStaff), touched(schoolId))
}

export function useAddInquiryActivity(schoolId: Id, inquiryId: Id) {
  return useKindWrite(
    (body: AddInquiryActivityDto) => apiPost<InquiryActivityResponseDto>(withSchool(`${BASE}/${seg(inquiryId ?? '')}/activities`, schoolId ?? ''), body, asStaff),
    touched(schoolId),
  )
}

/** Admits the child: the inquiry closes and the student and enrollment are made in one step. */
export function useAdmitInquiry(schoolId: Id, inquiryId: Id) {
  return useKindWrite(
    (body: AdmitInquiryDto) => apiPost<AdmitInquiryResponseDto & PickupToConfirm>(withSchool(`${BASE}/${seg(inquiryId ?? '')}/admit`, schoolId ?? ''), body, asStaff),
    [...touched(schoolId), ['students'], ['enrollments'], ['home', 'enrollment-fallback', schoolId]],
  )
}
