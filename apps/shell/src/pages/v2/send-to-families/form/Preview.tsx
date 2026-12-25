/** The form as a family gets it on their phone (the paper beside the steps). */
import { formatSchoolDate } from '@edforge/date-utils'
import type { FormDraft } from './model'

export function Preview({ draft, school }: { draft: FormDraft; school: string }) {
  return (
    <div role="img" aria-label="What families see" data-clarity-mask="true" className="mx-auto max-w-80 rounded-[2rem] border-[0.5px] border-separator bg-background-secondary p-5">
      <p className="m-0 text-xs text-text-secondary">{school}</p>
      <p className="ef-display m-0 mt-1 text-lg leading-6 font-[650]">{draft.title || 'Your title goes here'}</p>
      {draft.dueDate && <p className="m-0 text-xs text-text-secondary">{`Answer by ${formatSchoolDate(draft.dueDate, 'weekday')}`}</p>}
      {draft.note && <p className="m-0 mt-2 text-sm leading-5 whitespace-pre-line">{draft.note}</p>}
      {draft.questions.map((q) => (
        <div key={q.id} className="mt-3 border-t-[0.5px] border-separator pt-3">
          <p className="m-0 text-sm leading-5 font-semibold">
            {q.label || 'Your question'} {!q.required && <span className="font-normal text-text-secondary">optional</span>}
          </p>
          {q.type === 'text' ? (
            <div className="mt-1.5 h-12 rounded-lg border-[0.5px] border-separator" />
          ) : (
            <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-1.5 p-0">
              {(q.type === 'yes_no' ? ['Yes', 'No'] : q.options.filter(Boolean)).map((o, i) => (
                <li key={`${o}-${i}`} className="rounded-full bg-background-tertiary px-3 py-1 text-sm">{o}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {draft.signature && (
        <div className="mt-3 border-t-[0.5px] border-separator pt-3">
          <p className="m-0 text-sm font-semibold">Type your full name to sign</p>
          <div className="mt-1.5 h-9 rounded-lg border-[0.5px] border-separator" />
        </div>
      )}
    </div>
  )
}
