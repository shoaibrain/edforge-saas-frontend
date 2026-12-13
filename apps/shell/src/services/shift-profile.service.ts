import { readApiError } from '@edforge/api-client'
import { apiGet } from '../lib/api'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'

/**
 * GET /schools/:schoolId/shift-profile?date[&gradeLevel]: the day's bell, for one grade or every
 * grade. A date with no calendar row answers 404, which is "no profile", not a failure.
 */
export async function getShiftProfile(
  schoolId: string,
  date: string,
  gradeLevel?: string
): Promise<ShiftProfileResponseDto | null> {
  try {
    return await apiGet<ShiftProfileResponseDto>(`/schools/${schoolId}/shift-profile`, {
      date,
      ...(gradeLevel && { gradeLevel }),
    })
  } catch (err) {
    if (readApiError(err).status === 404) return null
    throw err
  }
}
