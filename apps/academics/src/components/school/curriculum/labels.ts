/**
 * Words and colours the Curriculum tabs share: subject group styles, grade
 * chip labels, credit and "offered this year" text, framework names.
 */
import type { LucideIcon } from 'lucide-react'
import { BookOpen, FlaskConical, Globe2, HeartPulse, Landmark, Languages, Leaf, MapPin, Shapes, Sigma, Sparkles } from 'lucide-react'
import type { CourseCheck, CourseFacts, FactGroup, Requirement, SubjectGroup } from '../../../lib/school/curriculum'
import type { SubjectTone } from '../../../lib/school/subject'
import type { ContentStandard } from '../../../types/wave1'
import type { CourseUsage } from './useCurriculumData'

export type Translate = (key: string, values?: Record<string, unknown>) => string

export const GROUP_STYLE: Record<SubjectGroup, { tone: SubjectTone; icon: LucideIcon }> = {
  mathematics: { tone: 'blue', icon: Sigma },
  nepali: { tone: 'orange', icon: Languages },
  english: { tone: 'violet', icon: BookOpen },
  social_studies: { tone: 'orange', icon: Landmark },
  science: { tone: 'teal', icon: FlaskConical },
  eph: { tone: 'teal', icon: Leaf },
  hpca: { tone: 'gold', icon: HeartPulse },
  local: { tone: 'gold', icon: MapPin },
  optional: { tone: 'violet', icon: Sparkles },
  pre_primary: { tone: 'violet', icon: Shapes },
  unclassified: { tone: 'gold', icon: Globe2 },
}

export const REQUIREMENT_BADGE: Record<Requirement, string> = {
  compulsory: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
  optional: 'bg-[rgb(var(--area-academics-soft))] text-[rgb(var(--area-academics-ink))]',
  school_added: 'bg-[rgb(var(--area-finance-soft))] text-[rgb(var(--area-finance-ink))]',
}

export const CHECK_ORDER: readonly CourseCheck[] = ['no_subject', 'outside_grades', 'duplicate', 'test']

/** "Grade 4" for a school grade number, the code itself for pre-primary and for codes the school does not run. */
export function gradeChipLabel(code: string, outside: boolean, t: Translate): string {
  return !outside && /^\d+$/.test(code) ? t('school.grade.one', { grade: code }) : code
}

export function creditText(facts: CourseFacts, t: Translate): string {
  if (facts.bands.length > 0 && facts.bands.every((b) => b === 'pre')) return t('school.curriculum.notCreditBearing')
  return facts.credits === null ? t('school.curriculum.creditsUnset') : t('school.curriculum.credits', { count: facts.credits })
}

/** `null`: this year's use isn't known (still loading, or it failed). */
export function offeredText(usage: CourseUsage | undefined | null, t: Translate): string {
  if (usage === null) return t('school.curriculum.usageUnknown')
  if (!usage) return t('school.curriculum.notOffered')
  return t('school.curriculum.offered', {
    classrooms: t('school.curriculum.classroomCount', { count: usage.classrooms }),
    students: t('school.curriculum.studentCount', { count: usage.students }),
  })
}

export function groupLabel(g: FactGroup<CourseFacts>, t: Translate): string | null {
  if (g.kind === 'none') return null
  if (g.kind === 'band') return g.value ? t(`school.curriculum.band.${g.value}`) : t('school.curriculum.noBand')
  if (g.kind === 'requirement') return t(`school.curriculum.requirement.${g.value}`)
  return t(`school.curriculum.group.${g.value}`)
}

export function gradeName(code: string | null | undefined, t: Translate): string {
  // A record without a grade says so; no grade is guessed for it.
  if (!code?.trim()) return t('school.grade.unknown')
  const key = code.trim().toUpperCase()
  if (/^\d+$/.test(key)) return t('school.grade.one', { grade: String(Number(key)) })
  const name = t(`school.curriculum.gradeName.${key}`)
  return name === `school.curriculum.gradeName.${key}` ? code : name
}

export function frameworkLabel(f: Pick<ContentStandard, 'title' | 'version'>, t: Translate): string {
  return t('school.curriculum.standards.frameworkName', { title: f.title, version: f.version })
}
