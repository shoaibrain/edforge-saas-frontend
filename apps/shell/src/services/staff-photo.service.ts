/**
 * The photo on a staff member's own record, which the staff list, their page
 * and messages show: the same three steps as the sign-in photo
 * (`usersService`). A person may change their own; an organization admin, anyone's.
 */
import { apiDelete, apiPatch, apiPost } from '../lib/api'
import type { PhotoUploadTicket } from './users.service'

const path = (staffId: string) => `/staff/${encodeURIComponent(staffId)}/photo`

export const staffPhotoService = {
  start: (staffId: string, body: { contentType: string; size: number }) => apiPost<PhotoUploadTicket>(path(staffId), body),
  complete: (staffId: string, key: string) => apiPatch<{ photoVersion: string; photoUrl: string }>(path(staffId), { key }),
  remove: (staffId: string) => apiDelete<void>(path(staffId)),
}
