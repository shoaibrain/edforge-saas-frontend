/**
 * What a family gets: the form as it will read on their phone, drawn from the
 * draft as it is typed (read only). Beside the editor on wide screens, one
 * tap away on a phone.
 */
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate } from '@edforge/date-utils'
import type { FormDraft } from './compose-model'

export function FamilyPreview({ draft, schoolName }: { draft: FormDraft; schoolName?: string }) {
  const { t, i18n } = useTranslation('academics')
  const due = draft.dueDate ? formatSchoolDate(draft.dueDate, 'weekday', { language: i18n.language }) : ''
  return (
    <div aria-label={t('forms.preview.label')} role="group" className="mx-auto flex w-full max-w-sm flex-col gap-4 rounded-[2rem] border border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-primary))] p-5 shadow-sm" data-clarity-mask="true">
      {schoolName && <p className="m-0 text-xs font-medium text-[rgb(var(--text-secondary))]">{schoolName}</p>}
      <p className="ef-display m-0 text-xl text-[rgb(var(--text-primary))]">{draft.title || t('forms.preview.untitled')}</p>
      {due && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('forms.preview.answerBy', { day: due })}</p>}
      {draft.body && <p className="m-0 whitespace-pre-line text-sm text-[rgb(var(--text-primary))]">{draft.body}</p>}
      {draft.questions.map((q) => (
        <div key={q.id} className="flex flex-col gap-2">
          <p className="m-0 text-sm font-medium text-[rgb(var(--text-primary))]">
            {q.label || t('forms.preview.noQuestion')}
            {!q.required && <span className="ms-1.5 font-normal text-[rgb(var(--text-secondary))]">{t('forms.optional')}</span>}
          </p>
          {q.type === 'yes_no' && (
            <div className="flex gap-2">
              {[t('forms.yes'), t('forms.no')].map((w) => (
                <span key={w} className="flex-1 rounded-xl border border-[rgb(var(--border-primary)/0.55)] py-2 text-center text-sm">
                  {w}
                </span>
              ))}
            </div>
          )}
          {q.type === 'choice' && (
            <div className="flex flex-col gap-1.5">
              {q.options.filter((o) => o.trim()).map((o) => (
                <span key={o} className="flex items-center gap-2 rounded-xl border border-[rgb(var(--border-primary)/0.55)] px-3 py-2 text-sm">
                  <i aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border border-[rgb(var(--border-primary))]" />
                  {o}
                </span>
              ))}
            </div>
          )}
          {q.type === 'text' && <span className="h-14 rounded-xl border border-[rgb(var(--border-primary)/0.55)]" />}
        </div>
      ))}
      {draft.requiresSignature && (
        <div className="flex flex-col gap-2">
          <p className="m-0 text-sm font-medium text-[rgb(var(--text-primary))]">{t('forms.preview.signature')}</p>
          <span className="h-9 rounded-xl border border-[rgb(var(--border-primary)/0.55)]" />
        </div>
      )}
    </div>
  )
}
