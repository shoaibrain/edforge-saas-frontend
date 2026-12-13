import { BookOpen, Briefcase, Building2, DoorOpen, Dumbbell, FlaskConical, Presentation, Utensils, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn } from '@edforge/ui'
import type { LocationType } from '@aibrains/shared-types'
import type { Occupant } from './rooms'

export function useRoomsText() {
  const { t, i18n } = useTranslation('scheduling')
  const language = i18n.language
  const n = (value: number) => localDigits(String(value), language)
  const k = (key: string, values?: Record<string, unknown>) => t(`rooms.${key}`, values)
  return { t, k, n, language }
}

const ICONS: Record<LocationType, LucideIcon> = {
  classroom: DoorOpen,
  lab: FlaskConical,
  gym: Dumbbell,
  auditorium: Presentation,
  library: BookOpen,
  office: Briefcase,
  cafeteria: Utensils,
  other: Building2,
}

const TONES: Record<LocationType, string> = {
  classroom: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  lab: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  gym: 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]',
  auditorium: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  library: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  office: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  cafeteria: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  other: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function RoomTypeIcon({ type, size = 'desk' }: { type: LocationType; size?: 'desk' | 'phone' }) {
  const Icon = ICONS[type]
  return (
    <span aria-hidden="true" className={cn('grid flex-none place-items-center rounded-lg', TONES[type], size === 'desk' ? 'h-9 w-9' : 'h-8 w-8')}>
      <Icon className={size === 'desk' ? 'h-4.5 w-4.5' : 'h-4 w-4'} strokeWidth={2} />
    </span>
  )
}

const CHIP: Record<Occupant['shift'], string> = {
  morning: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
  day: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  none: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

/** One class in a shift: its short name, in that shift's colour. */
export function OccupantChip({ occupant, label }: { occupant: Occupant; label?: string }) {
  return (
    <span className={cn('inline-flex h-6 max-w-full items-center rounded-full px-2 text-xs font-semibold', CHIP[occupant.shift])} title={label}>
      <span className="truncate">{occupant.name}</span>
    </span>
  )
}

export function ShiftHeading({ shift }: { shift: Occupant['shift'] }) {
  const { k } = useRoomsText()
  return <span className="text-2xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{k(`shift.${shift}`)}</span>
}

export function useRoomMeta() {
  const { k, n, language } = useRoomsText()
  return (room: { roomNumber: string; locationType: LocationType; capacity?: number; buildingName?: string; floorNumber?: number }) => {
    const parts = [
      k(`types.${room.locationType}`, { defaultValue: room.locationType }),
      room.capacity != null ? k('seats', { count: room.capacity, n: n(room.capacity) }) : null,
      room.floorNumber != null ? k('floor', { floor: localDigits(String(room.floorNumber), language) }) : null,
    ].filter(Boolean)
    return parts.join(' · ')
  }
}

export function roomAria(room: { roomNumber: string; locationType: LocationType }, k: (key: string, values?: Record<string, unknown>) => string): string {
  return k('roomAria', { room: room.roomNumber, type: k(`types.${room.locationType}`) })
}

/** The one suggestion on the page: classes the timetable cannot place in a room. */
export function UnplacedNotice({ count, names }: { count: number; names: readonly string[] }) {
  const { k, n } = useRoomsText()
  if (count === 0) return null
  const shown = names.filter(Boolean).slice(0, 3).join(', ')
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl bg-[rgb(var(--state-warning-bg))] px-3.5 py-3 text-[rgb(var(--state-warning-fg))]">
      <Building2 className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
      <span className="flex flex-col gap-0.5 text-phone-footnote">
        <b className="text-phone-subhead font-semibold">{k('unplaced.title', { count, n: n(count) })}</b>
        <span>{shown}</span>
        <span>{k('unplaced.hint')}</span>
      </span>
    </div>
  )
}
