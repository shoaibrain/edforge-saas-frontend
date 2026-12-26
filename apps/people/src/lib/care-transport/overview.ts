/**
 * What the Residence overview says about each residence tonight: whether night
 * attendance is taken, and what it found.
 */
import type { RollCallSheetResponseDto } from '@aibrains/shared-types'
import { countNight, nightRooms } from './night-attendance'

export interface Tonight {
  /** Saved, with every student not on a pass marked. */
  done: boolean
  in: number
  missing: number
  away: number
  takenAt?: string
}

export function tonightOf(sheet: RollCallSheetResponseDto): Tonight {
  const count = countNight(nightRooms(sheet))
  return {
    done: sheet.version > 0 && count.toCount === 0,
    in: count.counted - count.missing,
    missing: count.missing,
    away: count.away,
    takenAt: sheet.takenAt,
  }
}
