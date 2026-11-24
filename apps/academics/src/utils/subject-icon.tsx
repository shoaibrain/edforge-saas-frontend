/**
 * Subject Icon Mapping
 *
 * Returns a Lucide icon component based on subject area string.
 * Used for classroom card banner overlays and list view accents.
 */

import type { LucideIcon } from 'lucide-react'
import {
  Atom,
  Leaf,
  Sigma,
  Palette,
  BookOpen,
  Landmark,
  Wrench,
  Dumbbell,
  LayoutGrid,
} from 'lucide-react'

const SUBJECT_ICON_MAP: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /chem/i, icon: Atom },
  { match: /bio/i, icon: Leaf },
  { match: /math|algebra|calculus|geometry/i, icon: Sigma },
  { match: /art|studio|music|drama/i, icon: Palette },
  { match: /english|ela|literature/i, icon: BookOpen },
  { match: /history|social/i, icon: Landmark },
  { match: /voc|auto|tech/i, icon: Wrench },
  { match: /pe|physical/i, icon: Dumbbell },
]

export function getSubjectIcon(subjectArea?: string): LucideIcon {
  if (!subjectArea) return LayoutGrid
  const lower = subjectArea.toLowerCase()
  for (const entry of SUBJECT_ICON_MAP) {
    if (entry.match.test(lower)) return entry.icon
  }
  return LayoutGrid
}
