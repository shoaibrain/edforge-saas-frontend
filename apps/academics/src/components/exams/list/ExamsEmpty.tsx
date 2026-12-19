/**
 * A year with no exams, as the frame draws it (A.shape, P-9 + L-6): the
 * list's real columns with three faint rows, and the one step inside. A phone
 * shows the step alone.
 */
import type { ReactNode } from 'react'
import { Award } from 'lucide-react'
import { EmptyState } from '@edforge/ui'

const LEADS = ['62%', '48%', '55%']

export function ExamsEmpty({ columns, title, body, action, phone }: { columns: readonly string[]; title: string; body: string; action?: ReactNode; phone?: boolean }) {
  const block = (
    <EmptyState
      size="card"
      icon={<Award className="h-7 w-7" aria-hidden="true" />}
      title={<span id="exams-empty">{title}</span>}
      description={body}
      action={action}
    />
  )
  if (phone) return block
  const grid = { gridTemplateColumns: `minmax(0,2fr) repeat(${columns.length - 1}, minmax(0,1fr))` }
  return (
    <section aria-labelledby="exams-empty" className="overflow-hidden rounded-2xl bg-background-secondary pb-2 shadow-raised dark:shadow-none dark:ring-[0.5px] dark:ring-separator">
      <div aria-hidden="true">
        <div className="grid min-h-11 items-center gap-4 border-b-[0.5px] border-separator px-5 text-phone-footnote font-semibold leading-4.5 text-text-secondary" style={grid}>
          {columns.map((c) => (
            <span key={c} className="min-w-0 truncate">
              {c}
            </span>
          ))}
        </div>
        {LEADS.map((w) => (
          <div key={w} className="grid min-h-13 items-center gap-4 border-b-[0.5px] border-separator px-5" style={grid}>
            <i className="block h-2.5 rounded-full bg-background-tertiary" style={{ width: w }} />
            {columns.slice(1).map((c) => (
              <i key={c} className="block h-2.5 w-[56%] rounded-full bg-background-tertiary" />
            ))}
          </div>
        ))}
      </div>
      {block}
    </section>
  )
}
