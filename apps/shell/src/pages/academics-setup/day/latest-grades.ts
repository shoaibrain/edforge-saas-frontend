import { isVersionConflict } from '@edforge/ui'
import { getBellSchedules } from '@/services/bell-schedule.service'

const ATTEMPTS = 3

/**
 * A bell write that carries its grade list. The list is rebuilt on the one
 * saved now: what this person took out or added is applied to it, so a grade
 * someone else moved in the meantime stays where they put it.
 */
export async function writeOnLatestGrades<T>(
  schoolId: string,
  bellScheduleId: string,
  before: readonly string[],
  after: readonly string[],
  write: (grades: { gradeLevels: string[]; expectedVersion?: number }) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const latest = (await getBellSchedules(schoolId)).items.find((b) => b.bellScheduleId === bellScheduleId)
    const saved: readonly string[] = latest?.gradeLevels ?? before
    const kept = saved.filter((g) => after.includes(g) || !before.includes(g))
    const gradeLevels = [...kept, ...after.filter((g) => !before.includes(g) && !kept.includes(g))]
    const version = (latest as { version?: number } | undefined)?.version
    try {
      return await write({ gradeLevels, ...(version !== undefined && { expectedVersion: version }) })
    } catch (err) {
      if (attempt >= ATTEMPTS || !isVersionConflict(err)) throw err
    }
  }
}
