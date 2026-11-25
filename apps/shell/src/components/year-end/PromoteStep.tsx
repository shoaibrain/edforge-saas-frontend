/**
 * Close the year, step 1: promote students. Pick the year they move up into,
 * then grade by grade read the server's suggestion for every student (move
 * up, repeat, graduate, with the reasons), change any decision, and apply.
 * Decisions are written once; refused ones are listed and the ones that may
 * pass on a second try can be sent again.
 */
import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, InlineAlert, PreviewApply, Select, cn, type PreviewLine } from '@edforge/ui'
import { commitPromotion, evaluatePromotion, type CommitDecision, type CommitResponse, type EvaluationResponse } from './year-end.service'
import {
  commitFailure,
  gradeLabel,
  hasNoResults,
  nextGrade,
  reasonLines,
  startingDecision,
  targetYears,
  yearEndRefusal,
  type CommitFailureView,
  type Translate,
  type YearEndDecision,
  type YearOption,
} from './year-end'

export interface GradeOutcome {
  committed: number
  failures: CommitFailureView[]
  /** The decisions that were refused, kept to send again. */
  pending: CommitDecision[]
}

export interface PromoteStepProps {
  schoolId: string
  fromYear: YearOption
  years: readonly YearOption[]
  grades: readonly string[]
  calendarSystem: string
  canCommit: boolean
  targetYearId: string | null
  onTargetYear: (yearId: string) => void
  outcomes: Record<string, GradeOutcome>
  onOutcome: (grade: string, outcome: GradeOutcome) => void
}

export function PromoteStep({ schoolId, fromYear, years, grades, calendarSystem, canCommit, targetYearId, onTargetYear, outcomes, onOutcome }: PromoteStepProps) {
  const { t, i18n } = useTranslation('settings')
  const { targets, widened } = targetYears(fromYear, years)
  const target = targets.find((y) => y.id === targetYearId) ?? null
  const [grade, setGrade] = useState<string | null>(grades[0] ?? null)
  const yearLabel = (y: YearOption) => {
    const dates = formatSchoolDateRange(y.startDate, y.endDate, 'medium', { calendar: calendarSystem, language: i18n.language })
    return y.startDate && y.endDate ? `${y.name} · ${dates}` : y.name
  }

  if (targets.length === 0) {
    return <InlineAlert variant="warning">{t('yearEnd.promote.noTarget')}</InlineAlert>
  }

  return (
    <div className="flex flex-col gap-4">
      <Select
        label={t('yearEnd.promote.targetLabel')}
        helperText={t('yearEnd.promote.targetHelp', { year: fromYear.name })}
        required
        value={targetYearId}
        onChange={(v) => v && onTargetYear(v)}
        placeholder={t('yearEnd.promote.targetPlaceholder')}
        options={targets.map((y) => ({ value: y.id, label: yearLabel(y) }))}
      />
      {widened && <InlineAlert variant="warning">{t('yearEnd.promote.targetOverlap', { year: fromYear.name })}</InlineAlert>}

      {target && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[10rem_minmax(0,1fr)]">
          <nav aria-label={t('yearEnd.promote.gradesAria')} className="flex flex-row flex-wrap gap-1 md:flex-col">
            {grades.map((g) => (
              <button
                key={g}
                type="button"
                aria-current={grade === g ? 'true' : undefined}
                onClick={() => setGrade(g)}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium',
                  grade === g ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
                )}
              >
                {gradeLabel(g, t)}
                {outcomes[g] && outcomes[g].pending.length === 0 && (
                  <CheckCircle2 className="h-4 w-4 text-[rgb(var(--state-success-fg))]" aria-label={t('yearEnd.promote.gradeDone')} />
                )}
              </button>
            ))}
          </nav>

          {grade && (
            <GradePromotion
              key={`${target.id}:${grade}`}
              schoolId={schoolId}
              fromYear={fromYear}
              target={target}
              grade={grade}
              next={nextGrade(grades, grade)}
              canCommit={canCommit}
              outcome={outcomes[grade]}
              onOutcome={(o) => onOutcome(grade, o)}
              t={t}
            />
          )}
        </div>
      )}
    </div>
  )
}

function GradePromotion({ schoolId, fromYear, target, grade, next, canCommit, outcome, onOutcome, t }: {
  schoolId: string
  fromYear: YearOption
  target: YearOption
  grade: string
  next: string | null
  canCommit: boolean
  outcome: GradeOutcome | undefined
  onOutcome: (outcome: GradeOutcome) => void
  t: Translate
}) {
  const evaluation = useQuery({
    queryKey: ['yearEnd', 'evaluate', schoolId, fromYear.id, target.id, grade],
    queryFn: () => evaluatePromotion(schoolId, fromYear.id, target.id, grade),
    retry: false,
    staleTime: Infinity,
    enabled: !outcome,
  })
  const [changes, setChanges] = useState<Record<string, YearEndDecision>>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  const name = gradeLabel(grade, t)
  const nextName = next ? gradeLabel(next, t) : null
  const results = useMemo(() => evaluation.data?.results ?? [], [evaluation.data])
  const decisionOf = (enrollmentId: string, suggested: YearEndDecision | null) => changes[enrollmentId] ?? suggested
  const studentName = useMemo(() => namesOf(evaluation.data), [evaluation.data])

  const commit = useMutation({
    mutationFn: (decisions: CommitDecision[]) => commitPromotion(schoolId, fromYear.id, target.id, decisions),
    onSuccess: (response, decisions) => {
      setRefusal(null)
      onOutcome(toOutcome(response, decisions, outcome, t))
    },
    onError: (err) => setRefusal(yearEndRefusal(err, t)),
  })

  if (outcome) {
    const retryable = outcome.pending.filter((d) => outcome.failures.some((f) => f.enrollmentId === d.enrollmentId && f.retry))
    return (
      <section aria-label={name} className="flex flex-col gap-3">
        <InlineAlert variant={outcome.failures.length ? 'warning' : 'success'}>
          {t('yearEnd.promote.committed', { count: outcome.committed, grade: name })}
        </InlineAlert>
        {outcome.failures.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-semibold text-[rgb(var(--text-primary))]">{t('yearEnd.promote.failedTitle', { count: outcome.failures.length })}</h4>
            <ul className="flex flex-col gap-1.5 text-sm">
              {outcome.failures.map((f) => (
                <li key={f.enrollmentId} className="flex flex-wrap gap-x-2">
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{studentName.get(f.enrollmentId) ?? t('yearEnd.promote.unnamed')}</b>
                  <span className="text-[rgb(var(--text-secondary))]">{f.text}</span>
                </li>
              ))}
            </ul>
            {refusal && <InlineAlert variant="danger">{refusal}</InlineAlert>}
            {canCommit && retryable.length > 0 && (
              <div>
                <Button variant="outline" size="sm" onClick={() => commit.mutate(retryable)} isLoading={commit.isPending}>
                  {t('yearEnd.promote.retry', { count: retryable.length })}
                </Button>
              </div>
            )}
          </div>
        )}
      </section>
    )
  }

  const counts = { promoted: 0, retained: 0, graduated: 0 }
  let undecided = 0
  for (const r of results) {
    const decision = decisionOf(r.enrollmentId, startingDecision(r, !!next))
    if (decision) counts[decision] += 1
    else undecided += 1
  }
  const noResults = results.filter(hasNoResults)
  const mostlyNoResults = noResults.length > 0 && noResults.length * 2 >= results.length
  const decideNoResults = (decision: YearEndDecision) =>
    setChanges((prev) => ({ ...prev, ...Object.fromEntries(noResults.map((r) => [r.enrollmentId, decision])) }))
  const lines: PreviewLine[] = []
  if (counts.promoted > 0) lines.push({ id: 'promoted', tone: 'teal', label: t('yearEnd.promote.linePromoted', { count: counts.promoted, grade: nextName, year: target.name }) })
  if (counts.retained > 0) lines.push({ id: 'retained', tone: 'gold', label: t('yearEnd.promote.lineRetained', { count: counts.retained, grade: name, year: target.name }) })
  if (counts.graduated > 0) lines.push({ id: 'graduated', tone: 'red', label: t('yearEnd.promote.lineGraduated', { count: counts.graduated }) })
  if (undecided > 0) lines.push({ id: 'undecided', tone: 'muted', label: t('yearEnd.promote.lineUndecided', { count: undecided }) })
  const ended = evaluation.data?.endedEnrollments ?? []

  const apply = () => {
    const decisions = results.flatMap((r): CommitDecision[] => {
      const decision = decisionOf(r.enrollmentId, startingDecision(r, !!next))
      return decision ? [{ enrollmentId: r.enrollmentId, decision, ...(decision === 'promoted' && next && { targetGradeLevel: next }) }] : []
    })
    if (decisions.length === results.length) commit.mutate(decisions)
  }

  const options = [
    ...(nextName ? [{ value: 'promoted', label: t('yearEnd.promote.decision.promoted', { grade: nextName }) }] : []),
    { value: 'retained', label: t('yearEnd.promote.decision.retained', { grade: name }) },
    { value: 'graduated', label: t('yearEnd.promote.decision.graduated') },
  ]

  return (
    <section aria-label={name} className="flex min-w-0 flex-col gap-4">
      {mostlyNoResults && (
        <InlineAlert variant="warning" title={t('yearEnd.promote.noResultsTitle', { count: noResults.length, grade: name })}>
          <span className="flex flex-col gap-2">
            {t('yearEnd.promote.noResultsBody')}
            {canCommit && (
              <span className="flex flex-wrap gap-2">
                {nextName && (
                  <Button variant="outline" size="sm" onClick={() => decideNoResults('promoted')}>
                    {t('yearEnd.promote.noResultsAll', { decision: t('yearEnd.promote.decision.promoted', { grade: nextName }) })}
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => decideNoResults('retained')}>
                  {t('yearEnd.promote.noResultsAll', { decision: t('yearEnd.promote.decision.retained', { grade: name }) })}
                </Button>
              </span>
            )}
          </span>
        </InlineAlert>
      )}
      {evaluation.isSuccess && results.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              <th scope="col" className="py-2 pr-3">{t('yearEnd.promote.colStudent')}</th>
              <th scope="col" className="py-2 pr-3">{t('yearEnd.promote.colWhy')}</th>
              <th scope="col" className="py-2">{t('yearEnd.promote.colDecision')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[rgb(var(--border-secondary))]">
            {results.map((r) => {
              const suggested = startingDecision(r, !!next)
              const decision = decisionOf(r.enrollmentId, suggested)
              const who = r.studentName || t('yearEnd.promote.unnamed')
              return (
                <tr key={r.enrollmentId}>
                  <td className="py-2 pr-3 font-medium text-[rgb(var(--text-primary))]">{who}</td>
                  <td className="py-2 pr-3 text-[rgb(var(--text-secondary))]">
                    {reasonLines(r, t).map((line) => <span key={line} className="block">{line}</span>)}
                    {suggested && decision !== suggested && <span className="block text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{t('yearEnd.promote.changed')}</span>}
                  </td>
                  <td className="py-2">
                    <Select
                      aria-label={t('yearEnd.promote.decisionFor', { name: who })}
                      value={decision}
                      placeholder={t('yearEnd.promote.choose')}
                      onChange={(v) => v && setChanges((prev) => ({ ...prev, [r.enrollmentId]: v as YearEndDecision }))}
                      options={options}
                      disabled={!canCommit}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {ended.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          <h4 className="font-semibold text-[rgb(var(--text-primary))]">{t('yearEnd.promote.endedTitle', { count: ended.length })}</h4>
          <ul className="text-[rgb(var(--text-secondary))]">
            {ended.map((e) => (
              <li key={e.enrollmentId}>{t('yearEnd.promote.endedLine', { name: e.studentName || t('yearEnd.promote.unnamed'), status: t(`yearEnd.status.${e.status}`, { defaultValue: e.status }) })}</li>
            ))}
          </ul>
        </div>
      )}

      <PreviewApply
        layout="section"
        title={t('yearEnd.promote.previewTitle', { grade: name })}
        summary={t('yearEnd.promote.previewSummary', { from: fromYear.name, to: target.name })}
        state={evaluation.isPending ? 'loading' : evaluation.isError ? 'failed' : 'ready'}
        loadingLabel={t('yearEnd.promote.loading')}
        failed={{ message: evaluation.isError ? yearEndRefusal(evaluation.error, t) : '', retryLabel: t('yearEnd.retry'), onRetry: () => evaluation.refetch() }}
        lines={lines}
        empty={t('yearEnd.promote.empty', { grade: name })}
        warnings={results.length > 0 ? [t('yearEnd.promote.finalWarning')] : []}
        refusal={refusal ? <InlineAlert variant="danger">{refusal}</InlineAlert> : undefined}
        confirm={canCommit && results.length > 0 ? { label: t('yearEnd.promote.confirm') } : undefined}
        primary={canCommit && results.length > 0 ? { label: t('yearEnd.promote.apply', { grade: name }), onClick: apply, busy: commit.isPending, disabled: undecided > 0 } : undefined}
      />
      {!canCommit && results.length > 0 && <InlineAlert variant="info">{t('yearEnd.promote.roleRead')}</InlineAlert>}
    </section>
  )
}

function namesOf(data: EvaluationResponse | undefined): Map<string, string> {
  const names = new Map<string, string>()
  for (const r of data?.results ?? []) if (r.studentName) names.set(r.enrollmentId, r.studentName)
  return names
}

function toOutcome(response: CommitResponse, sent: CommitDecision[], before: GradeOutcome | undefined, t: Translate): GradeOutcome {
  const resent = new Set(sent.map((d) => d.enrollmentId))
  const failures = [
    ...(before?.failures ?? []).filter((f) => !resent.has(f.enrollmentId)),
    ...(response.failures ?? []).map((f) => commitFailure(f, t)),
  ]
  const failed = new Set(failures.map((f) => f.enrollmentId))
  return {
    committed: (before?.committed ?? 0) + response.committedCount,
    failures,
    pending: [...(before?.pending ?? []), ...sent].filter((d, i, all) => failed.has(d.enrollmentId) && all.findIndex((x) => x.enrollmentId === d.enrollmentId) === i),
  }
}
