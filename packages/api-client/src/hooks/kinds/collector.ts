/** Collector: who may collect a student, and, for the people who hand the student over, who never may. */
import { apiDelete, apiGet, apiPost, type RoleContext } from '../../index'
import { isCode } from '../../errors'
import { asStaff, metaFor, seg, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'
import { store } from './store'
import type { Collector, CollectorAdded, CollectorRequest, NeverHandTo, NewCollector, StudentCollectors } from './unpublished'

const of = (studentId: Id, rest = '') => `/academics/students/${seg(studentId ?? '')}/${rest}`
const quiet = { feature: 'acadCollectors', awaitsRelease: true } as const

export const collectorKeys = {
  list: (schoolId: Id, studentId: Id, role?: string) => ['collectors', schoolId, studentId, role ?? null] as const,
  classmates: (schoolId: Id, studentId: Id, role?: string) => ['collector-classmates', schoolId, studentId, role ?? null] as const,
  requests: (schoolId: Id, studentId: Id, role?: string) => ['collector-requests', schoolId, studentId, role ?? null] as const,
}

/** Any student's list may change: a request accepted here is on another family's child. */
const touched = (schoolId: Id) => [['collectors', schoolId], ['collector-requests', schoolId]]

/** Guardians marked as able to collect, and the people added: always, or for dates still to come. */
export function useStudentCollectors(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: collectorKeys.list(schoolId, studentId, role),
    fetch: () => apiGet<StudentCollectors>(of(studentId, 'collectors'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead, ...quiet,
  })
}

/** Students in the child's own classes whose parent the family may pick. Only a guardian may ask. A token lasts a day, so ask when the picker opens. */
export function useClassmatesToCollect(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: collectorKeys.classmates(schoolId, studentId, role),
    fetch: () => apiGet<{ items: { candidateToken: string; firstName: string; lastInitial: string }[] }>(of(studentId, 'collectors/friend-candidates'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead, ...quiet,
  })
}

/** Other families' children that this student's family is asked to collect. */
export function useCollectorRequests(schoolId: Id, studentId: Id, { canRead, role }: Access = {}) {
  return useKindRead({
    queryKey: collectorKeys.requests(schoolId, studentId, role),
    fetch: () => apiGet<{ items: CollectorRequest[] }>(of(studentId, 'collector-requests'), { schoolId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead, ...quiet,
  })
}

/** Uploads a JPEG or PNG of up to 5 MB and gives the id a new collector names it by. */
export function useUploadCollectorPhoto(schoolId: Id, studentId: Id, role?: RoleContext) {
  return useKindWrite(async (file: File) => {
    const { photoUploadId, uploadUrl } = await apiPost<{ photoUploadId: string; uploadUrl: string }>(
      withSchool(of(studentId, 'collectors/photo-uploads'), schoolId ?? ''), { fileType: file.type, fileSize: file.size }, metaFor(role),
    )
    await store(uploadUrl, file)
    return photoUploadId
  }, [])
}

const SCAN_TRIES = 10
const SCAN_WAIT_MS = 2000

/**
 * Adds someone. A new photo is checked for safety first, which takes a few
 * seconds: until then the server asks for the same request again, so this
 * sends it again, for about 20 seconds.
 */
export function useAddCollector(schoolId: Id, studentId: Id, role?: RoleContext) {
  return useKindWrite(async (body: NewCollector) => {
    for (let tries = 1; ; tries++) {
      try {
        return await apiPost<CollectorAdded>(withSchool(of(studentId, 'collectors'), schoolId ?? ''), body, metaFor(role))
      } catch (error) {
        if (tries === SCAN_TRIES || !isCode(error, 'COLLECTOR_PHOTO_SCANNING')) throw error
        await new Promise((resolve) => setTimeout(resolve, SCAN_WAIT_MS))
      }
    }
  }, touched(schoolId))
}

export function useRemoveCollector(schoolId: Id, studentId: Id, role?: RoleContext) {
  return useKindWrite((collectorId: string) => apiDelete<void>(withSchool(of(studentId, `collectors/${seg(collectorId)}`), schoolId ?? ''), metaFor(role)), touched(schoolId))
}

/** This family agrees to collect another family's child. `studentId` is that child, as the request names them. */
export function useAcceptCollectorRequest(schoolId: Id, role?: RoleContext) {
  return useKindWrite(
    ({ studentId, collectorId }: { studentId: string; collectorId: string }) =>
      apiPost<Collector>(withSchool(of(studentId, `collectors/${seg(collectorId)}/accept`), schoolId ?? ''), undefined, metaFor(role)),
    touched(schoolId),
  )
}

/** School administration only. The family is never told of an entry. */
export function useAddNeverHandTo(schoolId: Id, studentId: Id) {
  return useKindWrite(
    (body: { name: string; contactId?: string; note?: string }) => apiPost<NeverHandTo>(withSchool(of(studentId, 'never-hand-to'), schoolId ?? ''), body, asStaff),
    touched(schoolId),
  )
}

export function useRemoveNeverHandTo(schoolId: Id, studentId: Id) {
  return useKindWrite((entryId: string) => apiDelete<void>(withSchool(of(studentId, `never-hand-to/${seg(entryId)}`), schoolId ?? ''), asStaff), touched(schoolId))
}

/** Every bus rider's collectors for one afternoon, for the gate. School administration only. */
export interface GateRider {
  studentId: string
  routeId: string
  collectors: Collector[]
  neverHandTo: { name: string; photoVersion?: string }[]
}

export function useGateCollectors(schoolId: Id, date: string, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: [...collectorKeys.list(schoolId, null, 'Staff'), 'gate', date],
    fetch: () => apiGet<{ date: string; items: GateRider[] }>('/academics/transport/collectors', { schoolId, date }, asStaff),
    ready: !!schoolId, canRead, awaitsRelease: true, feature: ['acadCollectors', 'acadTransport'],
  })
}

/** A collector's photo for `useApiImage`: the 96px copy. Undefined when there is none. */
export function collectorPhotoPath(schoolId: string, studentId: string, { collectorId, photoVersion }: Pick<Collector, 'collectorId' | 'photoVersion'>): string | undefined {
  if (!photoVersion) return undefined
  return `${withSchool(of(studentId, `collectors/${seg(collectorId)}/photo`), schoolId)}&size=96&v=${seg(photoVersion)}`
}
