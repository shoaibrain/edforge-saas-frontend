/**
 * The catalogue by subject: each competency with the outcomes under it, the
 * code first, then the text and grades. An outcome says whether a course
 * plans to cover it and whether this year's classwork or exams checked it;
 * a standard above outcomes counts the aligned ones shown under it. While
 * searching, a standard kept only for context (an ancestor of a match) is
 * dimmed.
 */
import { cn } from '@edforge/ui'
import { descendantIds, type StandardNode, type SubjectGroup } from '../../../lib/school/standards'
import type { StandardsCoverageRow } from '../../../types/wave1'
import { gradeName, type Translate } from './labels'

export type Coverage =
  | { status: 'loading' | 'failed' | 'staffOnly' | 'noYear' }
  | { status: 'ready'; aligned: Set<string>; assessed: Set<string>; rows: StandardsCoverageRow[] }

const INDENT = ['pl-4', 'pl-10', 'pl-16', 'pl-20', 'pl-24'] as const

const STATE = {
  assessed: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  aligned: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  notAligned: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
} as const

export interface StandardsTreeProps {
  groups: readonly SubjectGroup[]
  /** Standards with no child in the whole framework, not only among those shown. */
  outcomes: Set<string>
  /** While searching or filtering, the standards that match. */
  matched: Set<string> | null
  coverage: Coverage
  t: Translate
}

export function StandardsTree({ groups, outcomes, matched, coverage, t }: StandardsTreeProps) {
  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => {
        const label = g.subject ?? t('school.curriculum.standards.noSubject')
        return (
          <section key={label} aria-label={label} className="flex flex-col gap-2.5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[rgb(var(--text-primary))]">
              {label}
              <span className="font-medium text-[rgb(var(--text-tertiary))]">· {g.roots.reduce((n, r) => n + size(r), 0)}</span>
            </h2>
            <ul aria-label={t('school.curriculum.standards.treeLabel', { subject: label })} className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] overflow-hidden rounded-2xl bg-[rgb(var(--background-secondary))]">
              {g.roots.map((node) => (
                <Row key={node.standard.learningStandardId} node={node} depth={0} {...{ outcomes, matched, coverage, t }} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function size(node: StandardNode): number {
  return 1 + node.children.reduce((n, c) => n + size(c), 0)
}

type RowProps = Omit<StandardsTreeProps, 'groups'> & { node: StandardNode; depth: number }

function Row({ node, depth, outcomes, matched, coverage, t }: RowProps) {
  const s = node.standard
  const parent = !outcomes.has(s.learningStandardId)
  const context = matched !== null && !matched.has(s.learningStandardId)
  return (
    <li>
      <div className={cn('flex flex-wrap items-start gap-x-3 gap-y-1.5 py-3 pr-4', INDENT[Math.min(depth, INDENT.length - 1)])}>
        <span className="inline-flex h-6 flex-none items-center rounded-md bg-[rgb(var(--background-tertiary))] px-2 font-mono text-xs font-semibold text-[rgb(var(--text-primary))]">
          {s.learningStandardItemCode}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className={cn('text-sm', context ? 'text-[rgb(var(--text-tertiary))]' : 'text-[rgb(var(--text-primary))]', parent && 'font-semibold')}>{s.description}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]">
            {s.learningStandardCategory && <span>{t(`school.curriculum.standards.category.${s.learningStandardCategory}`)}</span>}
            {s.gradeLevels.map((g) => (
              <span key={g} className="inline-flex h-5 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2 font-semibold text-[rgb(var(--text-primary))]">
                {gradeName(g, t)}
              </span>
            ))}
          </span>
        </span>
        <State node={node} outcome={!parent} outcomes={outcomes} coverage={coverage} t={t} />
      </div>
      {node.children.length > 0 && (
        <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] border-t border-[rgb(var(--border-secondary))]">
          {node.children.map((child) => (
            <Row key={child.standard.learningStandardId} node={child} depth={depth + 1} {...{ outcomes, matched, coverage, t }} />
          ))}
        </ul>
      )}
    </li>
  )
}

function State({ node, outcome, outcomes, coverage, t }: { node: StandardNode; outcome: boolean; outcomes: Set<string>; coverage: Coverage; t: Translate }) {
  if (coverage.status !== 'ready') return null
  if (!outcome) {
    const under = descendantIds(node).filter((id) => outcomes.has(id))
    if (under.length === 0) return null
    return (
      <span className="flex-none text-xs text-[rgb(var(--text-secondary))]">
        {t('school.curriculum.standards.outcomesAligned', { aligned: under.filter((id) => coverage.aligned.has(id)).length, count: under.length })}
      </span>
    )
  }
  const id = node.standard.learningStandardId
  const state = coverage.assessed.has(id) ? 'assessed' : coverage.aligned.has(id) ? 'aligned' : 'notAligned'
  return (
    <span className={cn('inline-flex h-6 flex-none items-center rounded-md px-2 text-xs font-semibold', STATE[state])}>
      {t(`school.curriculum.standards.state.${state}`)}
    </span>
  )
}
