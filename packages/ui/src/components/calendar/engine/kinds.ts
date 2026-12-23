/**
 * Kinds and layers of dated things (CL-8). The badge says what a thing is: one
 * glyph per kind. The fill says whose it is: the layer owns the fill, and each
 * layer has its own lightness, so layers part without colour vision. Leave and
 * closures are absence and carry no hue. Kinds come from a descriptor list a
 * school can add to (ED-2): each value names its glyph and its layer.
 */
import type { LucideIcon } from 'lucide-react'
import {
  Banknote,
  BookOpen,
  Bus,
  CalendarDays,
  CalendarOff,
  Clock,
  Presentation,
  Siren,
  Trophy,
  UserX,
  Users,
} from 'lucide-react'
import { HeartPulseGlyph, ListChecksGlyph, MegaphoneGlyph } from './glyphs'

export type LayerId = 'events' | 'health' | 'holidays' | 'exams' | 'staff' | 'fees' | 'leave'

export interface CalendarLayerDef {
  id: LayerId
  /** "Terms and exams". */
  word: string
  /** The chip's word where the full one does not fit ("Exams"). */
  short?: string
  /** Leave and closures: hatched, no hue. */
  absence?: boolean
}

/** In the order the layer chips show (design cal.js LAYERS). */
export const LAYERS: readonly CalendarLayerDef[] = [
  { id: 'events', word: 'Events' },
  { id: 'health', word: 'Health and care', short: 'Health' },
  { id: 'holidays', word: 'Holidays', absence: true },
  { id: 'exams', word: 'Terms and exams', short: 'Exams' },
  { id: 'staff', word: 'Staff' },
  { id: 'fees', word: 'Fees' },
  { id: 'leave', word: 'Leave', absence: true },
]

export interface CalendarKindDef {
  id: string
  glyph: LucideIcon
  layer: LayerId
  /** The kind's word in a quick look and the schedule ("Exam", "Club"). */
  word: string
  /** What the quick look calls the item's `who` ("Role" for a person on leave). @default 'Who' */
  whoWord?: string
}

/** A layer's first kind lends the layer its mark. */
const BUILT_IN: readonly CalendarKindDef[] = [
  { id: 'exam', glyph: ListChecksGlyph, layer: 'exams', word: 'Exam' },
  { id: 'deadline', glyph: Clock, layer: 'exams', word: 'Deadline' },
  { id: 'school', glyph: MegaphoneGlyph, layer: 'events', word: 'School event' },
  { id: 'academic', glyph: BookOpen, layer: 'events', word: 'Class activity' },
  { id: 'drill', glyph: Siren, layer: 'events', word: 'Drill' },
  { id: 'club', glyph: Trophy, layer: 'events', word: 'Club' },
  { id: 'transport', glyph: Bus, layer: 'events', word: 'Transport' },
  { id: 'health', glyph: HeartPulseGlyph, layer: 'health', word: 'Health' },
  { id: 'meeting', glyph: Users, layer: 'staff', word: 'Staff' },
  { id: 'fees', glyph: Banknote, layer: 'fees', word: 'Fees' },
  { id: 'holiday', glyph: CalendarOff, layer: 'holidays', word: 'No school' },
  { id: 'leave', glyph: UserX, layer: 'leave', word: 'Leave', whoWord: 'Role' },
]

/** Kinds that are drawn but belong to no layer: a timetable period, a day in a quick look. */
const UNLAYERED: Readonly<Record<string, { glyph: LucideIcon; word: string }>> = {
  period: { glyph: Presentation, word: 'Period' },
  day: { glyph: CalendarDays, word: 'Day' },
}

export interface KindRegistry {
  get(id: string): CalendarKindDef | undefined
  /** A school's own descriptor value. Its id must be new, and its layer one of the seven. */
  add(def: CalendarKindDef): void
  all(): CalendarKindDef[]
  layerOf(id: string): LayerId | undefined
  kindsOf(layer: LayerId): CalendarKindDef[]
}

export function createKindRegistry(extra: readonly CalendarKindDef[] = []): KindRegistry {
  const kinds = new Map<string, CalendarKindDef>()
  const add = (def: CalendarKindDef) => {
    if (kinds.has(def.id) || def.id in UNLAYERED) throw new Error(`Calendar kind "${def.id}" already exists`)
    if (!LAYERS.some((l) => l.id === def.layer)) throw new Error(`Calendar kind "${def.id}" names an unknown layer "${def.layer}"`)
    kinds.set(def.id, def)
  }
  for (const def of BUILT_IN) add(def)
  for (const def of extra) add(def)
  return {
    get: (id) => kinds.get(id),
    add,
    all: () => [...kinds.values()],
    layerOf: (id) => kinds.get(id)?.layer,
    kindsOf: (layer) => [...kinds.values()].filter((k) => k.layer === layer),
  }
}

/** The glyph and word of any kind, layered or not; an unknown kind reads as a school event. */
export function glyphOf(registry: KindRegistry, id: string): { glyph: LucideIcon; word: string } {
  const known = registry.get(id) ?? UNLAYERED[id]
  if (known) return { glyph: known.glyph, word: known.word }
  const fallback = registry.get('school')!
  return { glyph: fallback.glyph, word: fallback.word }
}
