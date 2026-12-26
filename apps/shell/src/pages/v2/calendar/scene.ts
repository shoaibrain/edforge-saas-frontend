import type { ReactNode } from 'react'
import type { BellPeriod, CalendarFilters, CalendarItem, KindRegistry, QuickLookModel } from '@edforge/ui'
import type { V2Role } from '../../../config/nav-v2'
import type { SchoolClock } from './useSchoolClock'
import type { Dates } from './dates'
import type { PlaceInTime } from './usePlaceInTime'

/** What every view of the page draws from. */
export interface Scene {
  role: V2Role
  /** Cover a class is switched on, so a class with no teacher offers its sheet. */
  findCover: boolean
  phone: boolean
  today: string
  clock: SchoolClock
  place: PlaceInTime
  dates: Dates
  weekStart: number
  weekend: readonly number[]
  /** "Winter term", the one the day is in. */
  term: string
  items: readonly CalendarItem[]
  kinds: KindRegistry
  bell: readonly BellPeriod[]
  /** Each listed day's periods, by date. */
  bells: Readonly<Record<string, readonly BellPeriod[]>>
  filters: CalendarFilters
  /** What has its quick look open. */
  selected: string | undefined
  /** Opens a quick look; the open one closes. */
  onSelect: (id: string) => void
  onClose: () => void
  /** The address with a quick look open. */
  hrefFor: (id: string) => string
}

export interface Look {
  look: QuickLookModel
  kinds: KindRegistry
  onClose: () => void
  actions?: ReactNode
}
