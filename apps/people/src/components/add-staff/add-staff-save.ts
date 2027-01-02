/**
 * What Add staff sends, so that a person is made once: when a save fails after
 * the record was written (or its answer is lost), the record is found by its
 * email and staff number and only what is still missing is sent again.
 */
import { readApiError } from '@edforge/api-client/errors'
import type { CreateStaffDto, CreateStaffWithUserDto, StaffResponseDto } from '@aibrains/shared-types'
import { staffService } from '../../services/staff.service'
import { apiPatch } from '../../lib/api'

export interface Made {
  staffId: string
  /** False when a login was asked for and the record has none. */
  loginMade: boolean
}

/** The record an earlier send of this same form made, if it did. Throws when the lookup can't say. */
export async function findMade(dto: { email: string; staffUniqueId: string }): Promise<StaffResponseDto | null> {
  return staffService.getStaffByEmail(dto.email.trim().toLowerCase()).then(
    (s) => (s && s.staffUniqueId === dto.staffUniqueId ? s : null),
    (err: unknown) => {
      if (readApiError(err).status === 404) return null
      throw err
    },
  )
}

export const madeFrom = (found: StaffResponseDto, withLogin: boolean): Made => ({ staffId: found.staffId, loginMade: !withLogin || !!found.userId })

export async function createOnce(dto: CreateStaffDto | CreateStaffWithUserDto, withLogin: boolean): Promise<Made> {
  try {
    if (withLogin) {
      const created = await staffService.createStaffWithUser(dto as CreateStaffWithUserDto)
      return { staffId: created.staff.staffId, loginMade: true }
    }
    const created = await staffService.createStaff(dto as CreateStaffDto)
    return { staffId: created.staffId, loginMade: true }
  } catch (err) {
    const found = await findMade(dto as CreateStaffDto).catch(() => null)
    if (found) return madeFrom(found, withLogin)
    throw err
  }
}

/** The staff number the form made up is already somebody's: another is tried. */
export function isNumberTaken(err: unknown): boolean {
  const { status, message } = readApiError(err)
  return status === 409 && /unique id/i.test(message ?? '')
}

/** The login for a record that was saved without it. */
export async function makeLogin(staffId: string): Promise<boolean> {
  try {
    await staffService.giveLogin(staffId)
    return true
  } catch (err) {
    return readApiError(err).code === 'STAFF_ALREADY_HAS_LOGIN'
  }
}

/** Each class gets its new teacher. Returns the ones that didn't move. */
export async function moveClasses(
  classes: ReadonlyArray<{ sectionId: string; version?: number }>,
  teacherId: string,
  schoolId: string,
): Promise<string[]> {
  const left: string[] = []
  for (const { sectionId, version } of classes) {
    try {
      await apiPatch(`/academics/sections/${encodeURIComponent(sectionId)}?schoolId=${encodeURIComponent(schoolId)}`, {
        primaryTeacherId: teacherId,
        ...(version !== undefined && { expectedVersion: version }),
      })
    } catch {
      left.push(sectionId)
    }
  }
  return left
}
