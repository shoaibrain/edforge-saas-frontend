/**
 * Attendance devices (design: pending/devices): what the list says about each
 * reader. "Seen" is its last tap, on the school's own date.
 */
import type { DeviceCredentialKind } from '@aibrains/shared-types'
import { addIsoDays, schoolDayOf } from '@edforge/date-utils'

export interface AttendanceDevice {
  deviceId: string
  label: string
  location?: string
  accepts: DeviceCredentialKind[]
  status: 'active' | 'retired'
  keyIssuedAt: string
  lastSeenAt?: string
  createdAt: string
  createdBy: string
  version: number
}

/** "Reported in the last few minutes" (the drawing's success mark). */
const JUST_NOW_MS = 2 * 60_000

export type Seen = 'never' | 'now' | 'today' | 'yesterday' | 'older'

export function seenAs(device: AttendanceDevice, now: Date, timeZone?: string | null): Seen {
  if (!device.lastSeenAt) return 'never'
  const at = new Date(device.lastSeenAt)
  if (now.getTime() - at.getTime() < JUST_NOW_MS) return 'now'
  const today = schoolDayOf(now, timeZone)
  const day = schoolDayOf(at, timeZone)
  if (day === today) return 'today'
  return today && day === addIsoDays(today, -1) ? 'yesterday' : 'older'
}

export const isQuiet = (seen: Seen) => seen === 'yesterday' || seen === 'older'

/** Devices in the order they were added, grouped by where each stands; the ones with no place come last. */
export function byPlace(devices: readonly AttendanceDevice[]): { place: string | undefined; devices: AttendanceDevice[] }[] {
  const groups = new Map<string | undefined, AttendanceDevice[]>()
  for (const d of [...devices].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.label.localeCompare(b.label))) {
    groups.set(d.location, [...(groups.get(d.location) ?? []), d])
  }
  return [...groups].map(([place, rows]) => ({ place, devices: rows })).sort((a, b) => Number(!a.place) - Number(!b.place))
}

/** A name inside a sentence: "Library reader" reads "library reader"; "QR scanner" stays. */
export const inSentence = (words: string) => (/^\p{Lu}\p{Ll}/u.test(words) ? words[0].toLocaleLowerCase() + words.slice(1) : words)

/** The key in groups of four, for reading only; what is copied has no spaces. */
export const keyGroups = (key: string) => key.match(/.{1,4}/g) ?? []
