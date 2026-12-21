/**
 * The stages Grades and classes groups grades under. Display only: a code is
 * placed by the school's own code and is never renamed or normalised; a code
 * no stage lists goes to Other.
 */
import { BookOpen, Blocks, FlaskConical, GraduationCap, Layers, Pencil, type LucideIcon } from 'lucide-react'

export type StageId = 'early' | 'primary' | 'lowerSecondary' | 'secondary' | 'higherSecondary' | 'other'
export type StageTone = 'orange' | 'gold' | 'teal' | 'violet' | 'blue' | 'neutral'

export interface Stage {
  id: StageId
  icon: LucideIcon
  tone: StageTone
  codes: readonly string[]
}

export const STAGES: readonly Stage[] = [
  { id: 'early', icon: Blocks, tone: 'orange', codes: ['ECD', 'PPC', 'PG', 'NUR', 'LKG', 'UKG', 'PK', 'K'] },
  { id: 'primary', icon: Pencil, tone: 'gold', codes: ['1', '2', '3', '4', '5'] },
  { id: 'lowerSecondary', icon: BookOpen, tone: 'teal', codes: ['6', '7', '8'] },
  { id: 'secondary', icon: FlaskConical, tone: 'violet', codes: ['9', '10'] },
  { id: 'higherSecondary', icon: GraduationCap, tone: 'blue', codes: ['11', '12'] },
]

const OTHER_STAGE: Stage = { id: 'other', icon: Layers, tone: 'neutral', codes: [] }

export const STAGE_TONE: Record<StageTone, string> = {
  orange: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  gold: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  teal: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  violet: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
  blue: 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]',
  neutral: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
}

export function stageOf(code: string): Stage {
  return STAGES.find((s) => s.codes.includes(code)) ?? OTHER_STAGE
}

/** Items grouped by stage in stage order, keeping their own order inside a stage; empty stages are left out. */
export function groupByStage<T>(items: readonly T[], codeOf: (item: T) => string): { stage: Stage; items: T[] }[] {
  const groups = [...STAGES, OTHER_STAGE].map((stage) => ({ stage, items: [] as T[] }))
  for (const item of items) {
    const id = stageOf(codeOf(item)).id
    groups.find((g) => g.stage.id === id)!.items.push(item)
  }
  return groups.filter((g) => g.items.length > 0)
}
