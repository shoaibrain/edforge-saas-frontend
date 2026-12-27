/**
 * Fields of the family's bus view that the published shared-types don't carry
 * yet, copied from edforge uat 4f13459 (schemas/academics/transport.schema.ts;
 * `bus` from #2632). Swap for the package once it is published. Every field is
 * optional: production sends none of them until release 4.
 */
import type { StudentBusViewDto } from '@aibrains/shared-types'

interface TripStop {
  stopId: string
  reachedAt?: string
  leftAt?: string
  /** The trip's start plus the stop's learned median; null until three trips are learned. */
  expectedAt?: string | null
}

export type BusView = Omit<StudentBusViewDto, 'trip'> & {
  trip:
    | (NonNullable<StudentBusViewDto['trip']> & {
        stops?: TripStop[]
        /** Positive when late, negative when early. */
        lateMinutes?: number
        delay?: { minutes: number; at: string }
      })
    | null
  crew?: { driverFirstName?: string; aideFirstName?: string; plate?: string; busColour?: string; busLabel?: string } | null
  /** The route's usual bus, also with no trip running. */
  bus?: { label: string; busColour?: string; plate?: string } | null
}
