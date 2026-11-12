/**
 * Batch — who gets an invoice: whole grades (sent to the server as grade
 * codes), or students picked by hand, grouped by grade. Grade tiles take
 * counts, so they need no student list when the server counts them.
 */

import { useMemo, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Loader2, Search } from 'lucide-react'
import { Button, Input, SegmentedControl, cn } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { gradeGroupState, toggleGradeGroup, toggleStudent, UNKNOWN_GRADE, type GradeBucket } from './selection'
import { gradeLabelOf } from './labels'
import type { SelectionState } from './types'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'

export type WhoMode = 'grades' | 'students'

const SEARCH_LIMIT = 50

interface BatchWhoProps {
  mode: WhoMode
  onModeChange: (mode: WhoMode) => void
  /** Whole grades: each grade's active students. */
  gradeTiles: ReadonlyArray<{ grade: string; count: number }>
  /** Picking: the students, by grade. */
  buckets: ReadonlyArray<GradeBucket>
  selectedGrades: ReadonlySet<string>
  onSelectedGradesChange: (grades: Set<string>) => void
  selection: SelectionState
  onSelectionChange: (next: SelectionState) => void
  chosenCount: number
  chosenGradeCount: number
  rosterLoading: boolean
  rosterFailed: boolean
  onRetryRoster: () => void
}

export function BatchWho(props: BatchWhoProps) {
  const { t } = useTranslation('payments')
  const { mode, buckets, selectedGrades } = props
  const totalStudents = buckets.reduce((n, b) => n + b.students.length, 0)
  const tiles = props.gradeTiles.filter((g) => g.grade !== UNKNOWN_GRADE)

  const summary =
    props.chosenCount === 0
      ? t('generateInvoices.batch.nobody')
      : t('generateInvoices.batch.whoSummary', {
          students: t('generateInvoices.batch.students', { count: props.chosenCount }),
          grades: t('generateInvoices.batch.grades', { count: props.chosenGradeCount }),
        })

  const toggleGrade = (grade: string) => {
    const next = new Set(selectedGrades)
    if (next.has(grade)) next.delete(grade)
    else next.add(grade)
    props.onSelectedGradesChange(next)
  }

  return (
    <section aria-label={t('generateInvoices.batch.who')} className={CARD}>
      <div className={CARD_HEAD}>
        <h2 className={CARD_TITLE}>{t('generateInvoices.batch.who')}</h2>
        <span className="text-sm">{summary}</span>
        <SegmentedControl
          className="ml-auto"
          aria-label={t('generateInvoices.batch.byAria')}
          value={mode}
          onChange={(id) => props.onModeChange(id as WhoMode)}
          tabs={[
            { id: 'grades', label: t('generateInvoices.batch.wholeGrades') },
            { id: 'students', label: t('generateInvoices.batch.pickStudents') },
          ]}
        />
      </div>

      {props.rosterLoading ? (
        <p className="flex items-center gap-2 px-4 py-8 text-sm text-[rgb(var(--text-tertiary))]">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t('generateInvoices.batch.loadingRoster')}
        </p>
      ) : props.rosterFailed ? (
        <div role="alert" className="flex flex-col items-center gap-3 px-4 py-8 text-sm text-[rgb(var(--text-secondary))]">
          {t('generateInvoices.batch.rosterFailed')}
          <Button variant="outline" size="sm" onClick={props.onRetryRoster}>
            {t('actions.retry')}
          </Button>
        </div>
      ) : mode === 'grades' ? (
        <>
          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {tiles.map((tile) => {
              const on = selectedGrades.has(tile.grade)
              return (
                <button
                  key={tile.grade}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleGrade(tile.grade)}
                  className={cn(
                    'flex min-h-14 flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors',
                    on
                      ? 'border-[rgb(var(--action-primary-bg))] bg-[rgb(var(--state-success-bg)/0.6)]'
                      : 'border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] hover:border-[rgb(var(--border-secondary))]',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
                    {gradeLabelOf(tile.grade, t)}
                    {on && <Check className="h-3.5 w-3.5 text-[rgb(var(--state-success-fg))]" aria-hidden="true" />}
                  </span>
                  <span className={cn('text-xs', on ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>
                    {t('generateInvoices.batch.students', { count: tile.count })}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary)/0.6)] px-4 py-2.5 text-sm">
            <button
              type="button"
              onClick={() => props.onSelectedGradesChange(new Set(tiles.map((g) => g.grade)))}
              className="font-semibold text-[rgb(var(--state-success-fg))] hover:underline"
            >
              {t('generateInvoices.batch.allGrades', { count: tiles.reduce((n, g) => n + g.count, 0) })}
            </button>
            {selectedGrades.size > 0 && (
              <button
                type="button"
                onClick={() => props.onSelectedGradesChange(new Set())}
                className="text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-primary))]"
              >
                {t('generateInvoices.batch.clear')}
              </button>
            )}
            <span className="ml-auto text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.batch.gradesNote')} {t('generateInvoices.batch.leaveOut')}{' '}
              <button
                type="button"
                onClick={() => props.onModeChange('students')}
                className="font-medium text-[rgb(var(--state-success-fg))] hover:underline"
              >
                {t('generateInvoices.batch.pickInstead')}
              </button>
            </span>
          </div>
        </>
      ) : (
        <PickStudents
          buckets={buckets}
          selection={props.selection}
          onSelectionChange={props.onSelectionChange}
          totalStudents={totalStudents}
        />
      )}
    </section>
  )
}

function PickStudents({
  buckets,
  selection,
  onSelectionChange,
  totalStudents,
}: {
  buckets: ReadonlyArray<GradeBucket>
  selection: SelectionState
  onSelectionChange: (next: SelectionState) => void
  totalStudents: number
}) {
  const { t } = useTranslation('payments')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const q = query.trim().toLowerCase()

  const matches = useMemo(() => {
    if (!q) return []
    const out = []
    for (const bucket of buckets) {
      for (const s of bucket.students) {
        if (s.fullName.toLowerCase().includes(q) || (s.studentNumber ?? '').toLowerCase().includes(q)) {
          out.push(s)
          if (out.length >= SEARCH_LIMIT) return out
        }
      }
    }
    return out
  }, [buckets, q])

  const toggleOpen = (grade: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(grade)) next.delete(grade)
      else next.add(grade)
      return next
    })

  return (
    <div className="p-4">
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t('generateInvoices.batch.searchPlaceholder')}
        placeholder={t('generateInvoices.batch.searchPlaceholder')}
        prefix={<Search className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />}
        suffix={
          <span className="whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">
            {t('generateInvoices.batch.selectedInGrade', { selected: selection.selectedIds.size, count: totalStudents })}
          </span>
        }
      />

      <div className="mt-3 max-h-112 overflow-y-auto rounded-lg border border-[rgb(var(--border-primary))]">
        {q ? (
          matches.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.batch.noMatch', { query })}
            </p>
          ) : (
            matches.map((s) => (
              <StudentRow
                key={s.studentId}
                name={s.fullName}
                meta={`${gradeLabelOf(s.currentGradeLevel, t)}${s.studentNumber ? ` · ${s.studentNumber}` : ''}`}
                checked={selection.selectedIds.has(s.studentId)}
                onToggle={() => onSelectionChange(toggleStudent(selection, s.studentId))}
              />
            ))
          )
        ) : (
          buckets.map((bucket) => {
            const state = gradeGroupState(selection, bucket.students)
            const selectedHere = bucket.students.filter((s) => selection.selectedIds.has(s.studentId)).length
            const isOpen = open.has(bucket.grade)
            const label = gradeLabelOf(bucket.grade, t)
            return (
              <div key={bucket.grade} className="border-b border-[rgb(var(--border-primary))] last:border-b-0">
                <div className="flex items-center gap-3 bg-[rgb(var(--background-secondary)/0.6)] px-3 py-2">
                  <input
                    type="checkbox"
                    checked={state === 'on'}
                    ref={(el) => {
                      if (el) el.indeterminate = state === 'mixed'
                    }}
                    onChange={() => onSelectionChange(toggleGradeGroup(selection, bucket.students))}
                    aria-label={t('generateInvoices.batch.selectGrade', { grade: label })}
                    className="h-4 w-4 accent-[rgb(var(--action-primary-bg))]"
                  />
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleOpen(bucket.grade)}
                    className="flex flex-1 items-center gap-2 text-left text-sm"
                  >
                    <span className="font-semibold text-[rgb(var(--text-primary))]">{label}</span>
                    <span className="text-xs text-[rgb(var(--text-tertiary))]">
                      {t('generateInvoices.batch.selectedInGrade', { selected: selectedHere, count: bucket.students.length })}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="ml-auto h-4 w-4 text-[rgb(var(--text-tertiary))]" />
                    ) : (
                      <ChevronRight className="ml-auto h-4 w-4 text-[rgb(var(--text-tertiary))]" />
                    )}
                  </button>
                </div>
                {isOpen &&
                  bucket.students.map((s) => (
                    <StudentRow
                      key={s.studentId}
                      name={s.fullName}
                      meta={s.studentNumber ?? ''}
                      checked={selection.selectedIds.has(s.studentId)}
                      onToggle={() => onSelectionChange(toggleStudent(selection, s.studentId))}
                    />
                  ))}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

function StudentRow({ name, meta, checked, onToggle }: { name: string; meta: string; checked: boolean; onToggle: () => void }) {
  const { t } = useTranslation('payments')
  return (
    <label className="flex cursor-pointer items-center gap-3 border-t border-[rgb(var(--border-primary)/0.6)] px-3 py-2 pl-9 text-sm hover:bg-[rgb(var(--background-secondary)/0.5)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        aria-label={t('generateInvoices.batch.selectStudent', { name })}
        className="h-4 w-4 accent-[rgb(var(--action-primary-bg))]"
      />
      <span className="min-w-0 flex-1 truncate text-[rgb(var(--text-primary))]">{name}</span>
      {meta && <span className="font-mono text-xs text-[rgb(var(--text-tertiary))]">{meta}</span>}
    </label>
  )
}
