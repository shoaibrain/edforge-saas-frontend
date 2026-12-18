/** The exam's lifecycle card: Draft, Scheduled, Marking, Results, Published, and where the exam stands at its end. */
import type { ReactNode } from 'react'
import type { ExamStatus } from '@aibrains/shared-types'
import { cn, useIsPhone } from '@edforge/ui'
import { ExamSteps } from '../list/parts'

export function ExamLifecycle({ status, side }: { status: ExamStatus; side?: ReactNode }) {
  const phone = useIsPhone()
  return (
    <div data-exam-lifecycle="" className={cn('rounded-2xl bg-background-secondary p-5 shadow-raised', phone ? 'flex flex-col gap-3 px-4 py-4' : 'mb-6 flex flex-wrap items-center gap-4')}>
      <ExamSteps status={status} compact={phone} />
      {side && (
        <>
          {!phone && <span className="flex-1" />}
          {side}
        </>
      )}
    </div>
  )
}
