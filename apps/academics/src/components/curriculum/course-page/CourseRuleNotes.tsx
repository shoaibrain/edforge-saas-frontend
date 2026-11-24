/**
 * What the course form says beside its fields about the server's checks: the
 * rule issues for a field, where the curriculum places the chosen subject,
 * and what an edit touches.
 */
import { AlertTriangle, XCircle } from 'lucide-react'
import { cn } from '@edforge/ui'
import { courseIssueText, gradeRange } from '../../../lib/course-rule-messages'
import type { CourseRuleIssue, CurriculumBand } from '../../../types/wave1'
import type { ImpactState } from './useCourseServerChecks'

type Translate = (key: string, values?: Record<string, unknown>) => string

const page = (t: Translate) => (key: string, values?: Record<string, unknown>) => t(`curriculumModule.coursePage.${key}`, values)

/** One line per issue, errors in danger and warnings in warning colour, each with its word for screen readers. */
export function RuleIssues({ issues, id, t }: { issues: readonly CourseRuleIssue[]; id?: string; t: Translate }) {
  if (issues.length === 0) return null
  const tp = page(t)
  return (
    <ul id={id} className="mt-2 flex flex-col gap-1">
      {issues.map((issue) => {
        const error = issue.severity === 'error'
        const Icon = error ? XCircle : AlertTriangle
        return (
          <li
            key={issue.code}
            className={cn(
              'flex items-start gap-1.5 text-xs font-medium',
              error ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-warning-fg))]',
            )}
          >
            <Icon className="mt-px h-3.5 w-3.5 flex-none" aria-hidden="true" />
            <span>
              <span className="sr-only">{error ? tp('issue.error') : tp('issue.warning')}: </span>
              {courseIssueText(issue, t)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

type Placement =
  | { band: CurriculumBand; role: 'compulsory'; as?: string }
  | { band: CurriculumBand; role: 'optional'; group: string; choose: number }
  | { band: CurriculumBand; role: 'stream'; streams: string[] }

function placements(bands: readonly CurriculumBand[], subject: string): Placement[] {
  return bands.flatMap((band): Placement[] => {
    const rule = band.compulsory.find((r) => (r.academicSubjects as string[]).includes(subject))
    if (rule) return [{ band, role: 'compulsory', as: rule.key === subject ? undefined : rule.label }]
    const group = band.optionalGroups.find((g) => (g.academicSubjects as string[]).includes(subject))
    if (group) return [{ band, role: 'optional', group: group.label, choose: group.choose }]
    const streams = band.streams.filter((s) => (s.academicSubjects as string[]).includes(subject))
    return streams.length > 0 ? [{ band, role: 'stream', streams: streams.map((s) => s.label) }] : []
  })
}

/** Where the archetype's curriculum teaches the subject, band by band (GET /grade-level-rules). */
export function CurriculumPlacement({ bands, subject, t }: { bands: readonly CurriculumBand[] | undefined; subject: string | undefined; t: Translate }) {
  if (!bands || bands.length === 0 || !subject) return null
  const tp = page(t)
  const found = placements(bands, subject)
  const parts = found.map((p) => {
    const grades = gradeRange(p.band.grades, t)
    if (p.role === 'compulsory') return p.as ? tp('curriculum.compulsoryAs', { grades, name: p.as }) : tp('curriculum.compulsory', { grades })
    if (p.role === 'optional') return tp('curriculum.optional', { grades, group: p.group, count: p.choose })
    return tp('curriculum.stream', { grades, streams: p.streams.join(', ') })
  })
  return (
    <p className="mt-2 text-xs text-[rgb(var(--text-secondary))]">
      <span className="font-semibold text-[rgb(var(--text-primary))]">{tp('curriculum.title')}</span>{' '}
      {parts.length > 0 ? parts.join(' · ') : tp('curriculum.none')}
    </p>
  )
}

/** What an edit touches, under the rail's changes (GET /courses/:id/impact). */
export function CourseImpactNote({ impact, t }: { impact: ImpactState | undefined; t: Translate }) {
  if (!impact) return null
  const tp = page(t)
  let text: string
  if (impact.status === 'loading') text = tp('impact.loading')
  else if (impact.status === 'failed') text = tp('impact.failed')
  else if (impact.data.activeSectionCount === 0 && impact.data.examCount === 0) text = tp('impact.none')
  else {
    text = tp('impact.inUse', {
      classrooms: tp('impact.classrooms', { count: impact.data.activeSectionCount }),
      slots: impact.data.timetableSlots,
      exams: tp('impact.exams', { count: impact.data.examCount }),
    })
  }
  return (
    <p
      className={cn(
        'mt-3 border-t border-[rgb(var(--border-secondary))] pt-3 text-xs',
        impact.status === 'failed' ? 'text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-secondary))]',
      )}
    >
      {text}
    </p>
  )
}
