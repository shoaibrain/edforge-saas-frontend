/**
 * Words and colours the Curriculum views share: subject group styles, grade
 * names, framework names.
 */
import type { LucideIcon } from 'lucide-react'
import { BookOpen, FlaskConical, Globe2, HeartPulse, Landmark, Languages, Leaf, MapPin, Shapes, Sigma, Sparkles } from 'lucide-react'
import type { SubjectGroup } from '../../../lib/school/curriculum'
import type { SubjectTone } from '../../../lib/school/subject'
import type { ContentStandard } from '../../../types/wave1'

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

export function gradeName(code: string, t: Translate): string {
  const key = code.trim().toUpperCase()
  if (/^\d+$/.test(key)) return t('school.grade.one', { grade: String(Number(key)) })
  const name = t(`school.curriculum.gradeName.${key}`)
  return name === `school.curriculum.gradeName.${key}` ? code : name
}

export function frameworkLabel(f: Pick<ContentStandard, 'title' | 'version'>, t: Translate): string {
  return t('school.curriculum.standards.frameworkName', { title: f.title, version: f.version })
}
