/**
 * A login email change reissues the login under a new user id. Staff reads
 * are eventually consistent, so for a short while a refetch can still name
 * the old id, which no longer exists: every read or write against it fails.
 * This remembers each change for that window and puts the new login back
 * into any staff record that still names the old one.
 */

import type { LoginEmailChangeResultDto, StaffResponseDto } from '@aibrains/shared-types'

const WINDOW_MS = 2 * 60_000

interface MovedLogin {
  previousUserId: string
  userId: string
  email: string
  at: number
}

const moved = new Map<string, MovedLogin>()

export function rememberMovedLogin(staffId: string, result: LoginEmailChangeResultDto, now = Date.now()): void {
  moved.set(staffId, { previousUserId: result.previousUserId, userId: result.userId, email: result.email, at: now })
}

/** Whether a read of this staff record may still return the old login. */
export function isLoginMovePending(staffId: string, now = Date.now()): boolean {
  const entry = moved.get(staffId)
  if (entry && now - entry.at > WINDOW_MS) moved.delete(staffId)
  return moved.has(staffId)
}

/** The staff record with its moved login, when a read still names the old one. */
export function withMovedLogin(staff: StaffResponseDto, now = Date.now()): StaffResponseDto {
  if (!isLoginMovePending(staff.staffId, now)) return staff
  const entry = moved.get(staff.staffId)!
  if (staff.userId === entry.userId) {
    moved.delete(staff.staffId)
    return staff
  }
  if (staff.userId !== entry.previousUserId) return staff
  return { ...staff, userId: entry.userId, email: entry.email, accessStatus: 'invited' }
}

export function forgetMovedLogins(): void {
  moved.clear()
}
