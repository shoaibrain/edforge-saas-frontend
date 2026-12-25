import { isVersionConflict } from '@edforge/ui'
import type { UpdateStudentDto } from '../../services/academics.service'
import { guardiansNow } from './guardians-now'

type Latest = Awaited<ReturnType<typeof guardiansNow>>

const ATTEMPTS = 3

/**
 * Reads the guardians, lets `build` make the new list from them, and saves it
 * against the version read. Another save in between starts again. `build`
 * returns null when nothing should be written.
 */
export async function saveGuardians(
  studentId: string,
  schoolId: string | null | undefined,
  build: (latest: Latest) => NonNullable<UpdateStudentDto['guardians']> | null,
  write: (data: UpdateStudentDto) => Promise<unknown>,
): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    const latest = await guardiansNow(studentId, schoolId)
    const guardians = build(latest)
    if (!guardians) return false
    try {
      await write({ guardians, ...(latest.version !== undefined && { expectedVersion: latest.version }) })
      return true
    } catch (err) {
      if (attempt >= ATTEMPTS || !isVersionConflict(err)) throw err
    }
  }
}
