import { apiPost } from '@edforge/api-client'
import type { BoardingScansResponseDto } from '@aibrains/shared-types'
import type { Scan } from './helper-model'

export const sendScans = (schoolId: string, routeId: string, tripId: string, scans: Scan[]) =>
  apiPost<BoardingScansResponseDto>(
    `/academics/transport/routes/${encodeURIComponent(routeId)}/trips/${encodeURIComponent(tripId)}/scans`,
    { schoolId, scans },
    { meta: { roleContext: 'Staff' as const, gracefulDegradation: true } },
  )
