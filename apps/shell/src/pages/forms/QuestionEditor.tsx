/**
 * One question while writing a form: its kind, the words, the choices, and
 * whether an answer is needed. Questions lock once the form is published.
 */
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { GUARDIAN_FORM_QUESTION_TYPES } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, Switch, focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import type { QuestionDraft, QuestionProblem } from './compose-model'

export interface QuestionEditorProps {
  q: QuestionDraft
  index: number
  count: number
  locked: boolean
  problem?: QuestionProblem
  onChange: (next: QuestionDraft) => void
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}

export function QuestionEditor({ q, index, count, locked, problem, onChange, onMove, onRemove }: QuestionEditorProps) {
  const { t } = useTranslation('academics')
  const labelId = `q-${q.id}`
  const setOption = (i: number, v: string) => onChange({ ...q, options: q.options.map((o, j) => (j === i ? v : o)) })
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('forms.compose.questionN', { n: index + 1 })}</span>
        {!locked && (
          <div className="flex items-center">
            <Button variant="ghost" size="sm" className="min-h-11 min-w-11" onClick={() => onMove(-1)} disabled={index === 0} aria-label={t('forms.compose.moveUp', { n: index + 1 })}>
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11 min-w-11" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={t('forms.compose.moveDown', { n: index + 1 })}>
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11 min-w-11" onClick={onRemove} aria-label={t('forms.compose.removeQuestion', { n: index + 1 })}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
      <div role="radiogroup" aria-label={t('forms.compose.kind')} className="flex flex-wrap gap-2">
        {GUARDIAN_FORM_QUESTION_TYPES.map((kind) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={q.type === kind}
            disabled={locked}
            onClick={() => onChange({ ...q, type: kind, options: kind === 'choice' ? (q.options.length >= 2 ? q.options : ['', '']) : [] })}
            className={cn(
              'inline-flex min-h-11 items-center rounded-full border px-4 text-sm disabled:opacity-60',
              focusRingInset,
              q.type === kind ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]' : 'border-[rgb(var(--border-primary)/0.55)] text-[rgb(var(--text-primary))]',
            )}
          >
            {t(`forms.compose.kinds.${kind}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={labelId} className="text-sm font-medium text-[rgb(var(--text-secondary))]">
          {t('forms.compose.questionLabel')}
        </label>
        <Input id={labelId} value={q.label} onChange={(e) => onChange({ ...q, label: e.target.value })} maxLength={300} disabled={locked} data-clarity-mask="true" aria-invalid={problem === 'label' || undefined} />
        {problem === 'label' && (
          <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
            {t('forms.compose.problems.label')}
          </p>
        )}
      </div>
      {q.type === 'choice' && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-[rgb(var(--text-secondary))]">{t('forms.compose.options')}</span>
          {q.options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={o} onChange={(e) => setOption(i, e.target.value)} maxLength={100} disabled={locked} aria-label={t('forms.compose.optionN', { n: i + 1 })} data-clarity-mask="true" />
              {!locked && q.options.length > 2 && (
                <Button variant="ghost" size="sm" className="min-h-11 min-w-11" onClick={() => onChange({ ...q, options: q.options.filter((_, j) => j !== i) })} aria-label={t('forms.compose.removeOption', { n: i + 1 })}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          {!locked && q.options.length < 20 && (
            <Button variant="ghost" className="min-h-11 self-start" onClick={() => onChange({ ...q, options: [...q.options, ''] })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('forms.compose.addOption')}
            </Button>
          )}
          {(problem === 'options' || problem === 'optionsDiffer') && (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {t(`forms.compose.problems.${problem}`)}
            </p>
          )}
        </div>
      )}
      <Switch checked={q.required} onChange={(v) => onChange({ ...q, required: v })} disabled={locked} label={t('forms.compose.required')} />
    </li>
  )
}
