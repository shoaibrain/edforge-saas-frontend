/**
 * One step of Plan an exam (the Stepper form): a card with its number, or a
 * check once answered, its name, the answer on the right, and what the step
 * asks underneath.
 */
import { Children, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@edforge/ui'

export interface PlanStepProps {
  id: string
  n: number
  title: string
  done: boolean
  answer?: ReactNode
  compact?: boolean
  children?: ReactNode
}

export function PlanStep({ id, n, title, done, answer, compact, children }: PlanStepProps) {
  return (
    <section aria-labelledby={`${id}-title`} className={cn('rounded-[var(--radius-lg)] bg-background-secondary shadow-raised', compact ? 'p-4' : 'p-5')}>
      <div className="flex min-h-7 items-center gap-3">
        <span
          aria-hidden="true"
          className={cn('grid h-7 w-7 flex-none place-items-center rounded-full text-[0.8125rem] font-bold text-background-secondary', done ? 'bg-text-secondary' : 'bg-text-primary')}
        >
          {done ? <Check className="h-4 w-4" strokeWidth={2.5} /> : n}
        </span>
        <h2 id={`${id}-title`} className="m-0 flex-1 text-base font-semibold leading-6 text-text-primary">{title}</h2>
        {answer && <div className="min-w-0 text-right text-[0.8125rem] leading-[1.125rem] text-text-secondary">{answer}</div>}
      </div>
      {Children.toArray(children).length > 0 && <div className="mt-4">{children}</div>}
    </section>
  )
}
