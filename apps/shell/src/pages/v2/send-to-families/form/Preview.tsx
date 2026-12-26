/** The form as a family gets it on their phone (the paper beside the steps). */
import { formatSchoolDate } from '@edforge/date-utils'
import type { FormDraft } from './model'

const block = 'mb-2 rounded-xl bg-background-secondary px-3 py-2.5'
const line = 'm-0 mb-2 text-phone-footnote leading-4.5 font-semibold'

export function Preview({ draft, school }: { draft: FormDraft; school: string }) {
  return (
    <div role="img" aria-label="What families see" data-clarity-mask="true" className="mx-auto w-full max-w-90 rounded-[2.5rem] bg-text-primary p-2.5 shadow-[var(--shadow-raised)]">
      <div className="h-155 overflow-hidden rounded-[1.9375rem] bg-background-primary md:max-lg:h-140">
        <div className="h-full [mask-image:linear-gradient(to_bottom,black_86%,transparent)] px-4.5 pt-5.5 pb-5">
          <p className="m-0 mb-1.5 text-xs leading-4 text-text-secondary">{school}</p>
          <p className="ef-display m-0 mb-1.5 text-phone-title2 leading-6.5 font-[650]">{draft.title || 'Your title goes here'}</p>
          {draft.dueDate && <p className="m-0 mb-2.5 text-phone-footnote leading-4.5 text-text-secondary">{`For your child · answer by ${formatSchoolDate(draft.dueDate, 'weekday').split(',')[0]}, ${formatSchoolDate(draft.dueDate, 'monthDay')}`}</p>}
          {draft.note && <p className="m-0 mb-3 text-phone-footnote leading-4.75 whitespace-pre-line">{draft.note}</p>}
          {draft.questions.map((q) => (
            <div key={q.id} className={block}>
              <p className={line}>
                {q.label || 'Your question'} {!q.required && <span className="font-normal text-text-secondary">optional</span>}
              </p>
              {q.type === 'yes_no' && (
                <div className="grid grid-cols-2 gap-1.5 text-center text-phone-footnote font-medium">
                  <span className="rounded-lg bg-background-tertiary py-1.75">Yes</span>
                  <span className="rounded-lg bg-background-tertiary py-1.75">No</span>
                </div>
              )}
              {q.type === 'choice' &&
                q.options.filter(Boolean).map((o, i) => (
                  <span key={`${o}-${i}`} className="mt-1.5 flex items-center gap-2 text-phone-footnote">
                    <i className="h-3.5 w-3.5 rounded-full border-[1.5px] border-text-tertiary" />
                    {o}
                  </span>
                ))}
              {q.type === 'text' && <div className="h-8.5 rounded-lg border-[0.5px] border-separator" />}
            </div>
          ))}
          {draft.signature && (
            <div className={block}>
              <p className={line}>Type your full name to sign</p>
              <div className="h-7.5 rounded-lg border-[0.5px] border-separator" />
            </div>
          )}
          <div className="mt-2.5 rounded-xl bg-action-primary-bg py-2.75 text-center text-sm font-semibold text-action-primary-fg">Sign and send</div>
        </div>
      </div>
    </div>
  )
}
