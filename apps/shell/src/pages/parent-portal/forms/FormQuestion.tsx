/**
 * One question of a guardian form, answered on a calm single page: yes or no
 * as two big answers, a choice as a list of rows, a written answer as a box.
 * A required question says so only when it is missing (Rubric 12).
 */
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Textarea, focusRingInset } from '@edforge/ui'
import { cn } from '@/lib/utils'
import type { GuardianForm } from '@edforge/api-client/school-life'

type Question = GuardianForm['questions'][number]

const tile = (on: boolean) =>
  cn(
    'inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border px-4 text-base',
    focusRingInset,
    on
      ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
      : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
  )

export function FormQuestion({ q, value, onChange }: { q: Question; value: boolean | string | undefined; onChange: (v: boolean | string) => void }) {
  const { t } = useTranslation('portal')
  const labelId = `fq-${q.id}`
  return (
    <section className="flex flex-col gap-3" data-clarity-mask="true">
      <p id={labelId} className="m-0 text-base font-medium text-[rgb(var(--text-primary))]">
        {q.label}
        {!q.required && <span className="ms-2 text-sm font-normal text-[rgb(var(--text-secondary))]">{t('forms.optional')}</span>}
      </p>
      {q.type === 'yes_no' && (
        <div role="radiogroup" aria-labelledby={labelId} className="flex gap-3">
          {([true, false] as const).map((v) => (
            <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={tile(value === v)}>
              {value === v && <Check className="h-4 w-4" aria-hidden="true" />}
              {v ? t('forms.yes') : t('forms.no')}
            </button>
          ))}
        </div>
      )}
      {q.type === 'choice' && (
        <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-2">
          {(q.options ?? []).map((opt) => (
            <button key={opt} type="button" role="radio" aria-checked={value === opt} onClick={() => onChange(opt)} className={cn(tile(value === opt), 'justify-start')}>
              <span aria-hidden="true" className={cn('inline-block h-4 w-4 flex-none rounded-full border', value === opt ? 'border-[5px] border-[rgb(var(--tint))]' : 'border-[rgb(var(--border-primary))]')} />
              {opt}
            </button>
          ))}
        </div>
      )}
      {q.type === 'text' && (
        <Textarea aria-labelledby={labelId} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} rows={3} maxLength={2000} size="md" placeholder={t('forms.writeHere')} data-clarity-mask="true" />
      )}
    </section>
  )
}
