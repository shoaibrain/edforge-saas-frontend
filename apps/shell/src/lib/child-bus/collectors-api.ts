/**
 * Who collects a child today (edforge #2431 the list, #2432 the bus change), typed here until a
 * published package carries them. The school's switches acadCollectors and
 * acadTransportPlanChanges must both be on.
 */
import { apiDelete, apiGet, apiPost } from '../api'

export interface Collector {
  collectorId: string
  name: string
  relationship: string
  kind: 'standing' | 'dated'
  /** `guardian`: a parent on the child's record; always able to collect. */
  source?: 'guardian'
  validOn?: string[]
  status: 'active' | 'awaitingAcceptance' | 'needsOfficeCheck'
}

const parent = { meta: { roleContext: 'Parent' as const, gracefulDegradation: true } }
const student = (studentId: string) => encodeURIComponent(studentId)

export const listCollectors = (schoolId: string, studentId: string) =>
  apiGet<{ items: Collector[] }>(`/academics/students/${student(studentId)}/collectors`, { schoolId }, parent)

export const addCollector = (
  schoolId: string,
  studentId: string,
  body: { name: string; relationship: string; validOn: string[]; photoUploadId?: string; idempotencyKey: string },
) => apiPost<{ collector: Collector; alreadyChosen: Collector[] }>(`/academics/students/${student(studentId)}/collectors?schoolId=${encodeURIComponent(schoolId)}`, { kind: 'dated', ...body }, parent)

export const chooseCollector = (schoolId: string, studentId: string, collectorId: string, date: string, mutationId: string) =>
  apiPost<{ changeId: string }>(
    `/academics/transport/students/${student(studentId)}/plan-changes`,
    { schoolId, mutationId, kind: 'otherCollector', collectorId, directions: ['from_school'], dates: [date] },
    parent,
  )

/** The child is not riding these trips; the same mutationId sent again is the same notice. */
export const sayNotRiding = (schoolId: string, studentId: string, directions: ('to_school' | 'from_school')[], dates: string[], mutationId: string) =>
  apiPost<{ changeId: string }>(
    `/academics/transport/students/${student(studentId)}/plan-changes`,
    { schoolId, mutationId, kind: 'notRiding', directions, dates },
    parent,
  )

export const cancelChange = (schoolId: string, studentId: string, changeId: string) =>
  apiDelete<void>(`/academics/transport/students/${student(studentId)}/plan-changes/${encodeURIComponent(changeId)}?schoolId=${encodeURIComponent(schoolId)}`, parent)

/** A new person's photo, taken on the spot: a staging target, the file put there, then its id goes on the entry. */
export async function uploadPhoto(schoolId: string, studentId: string, file: File): Promise<string> {
  const target = await apiPost<{ photoUploadId: string; uploadUrl: string }>(
    `/academics/students/${student(studentId)}/collectors/photo-uploads?schoolId=${encodeURIComponent(schoolId)}`,
    { fileType: file.type, fileSize: file.size },
    parent,
  )
  const put = await fetch(target.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
  if (!put.ok) throw new Error('photo upload failed')
  return target.photoUploadId
}
