/**
 * The report card as families will see it (AC-13): the printed paper in
 * warm ink, light in either theme, beside the result sheet. The subjects
 * and their grades are the card's own.
 */
import type { ReactNode } from 'react'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { Printer, X } from 'lucide-react'
import { Button, cn } from '@edforge/ui'
import { cardLines } from '../../../lib/exams/cards'

export interface ReportCardPaperProps {
  card: ResultCardResponseDto
  school: string
  exam: string
  grade: string
  missing: readonly string[]
  num: (n: number, decimals?: number) => string
  t: (key: string, o?: Record<string, unknown>) => string
  onPrint: () => void
  onClose?: () => void
  /** The remark field, for a draft card the person may write on. */
  remark?: ReactNode
}

export function ReportCardPaper({ card, school, exam, grade, missing, num, t, onPrint, onClose, remark }: ReportCardPaperProps) {
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.results.paper.${key}`, o)
  const lines = cardLines(card)
  return (
    <section aria-label={k('label')} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="m-0 flex-1 px-0.5 text-sm font-semibold leading-5 text-text-secondary">{k('label')}</h2>
        {onClose && (
          <button type="button" aria-label={k('close')} onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-text-secondary hover:bg-background-tertiary">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="ef-look-light rounded-xl bg-background-secondary p-5 text-[0.8125rem] leading-5 text-text-primary shadow-raised">
        <div className="mb-2 flex justify-between gap-3">
          <b className="text-sm">{school}</b>
          <span>{exam}</span>
        </div>
        <div className="mb-2.5">
          {card.studentIdentity?.legalName} · {grade}
        </div>
        <div role="table" aria-label={k('subjects')} className="grid grid-cols-[minmax(0,1fr)_auto_auto] tabular-nums">
          <div role="row" className="contents">
            <span role="columnheader" className="border-b border-separator py-1.5 font-semibold text-text-secondary">{k('subject')}</span>
            <span role="columnheader" className="border-b border-separator px-3 py-1.5 text-right font-semibold text-text-secondary">{k('marks')}</span>
            <span role="columnheader" className="border-b border-separator py-1.5 text-right font-semibold text-text-secondary">{k('grade')}</span>
          </div>
          {lines.map((l) => (
            <div role="row" key={l.courseId} className="contents">
              <span role="rowheader" className="border-b border-separator py-1.5">{l.name}</span>
              <span role="cell" className="border-b border-separator px-3 py-1.5 text-right">{k('outOf', { marks: num(l.marks), max: num(l.max) })}</span>
              <span role="cell" className={cn('border-b border-separator py-1.5 text-right', l.ng && 'font-semibold text-state-danger-fg')}>{l.grade}</span>
            </div>
          ))}
          {missing.map((m) => (
            <div role="row" key={m} className="contents">
              <span role="rowheader" className="border-b border-separator py-1.5">{m}</span>
              <span role="cell" className="col-span-2 border-b border-separator py-1.5 text-right text-text-secondary">{k('notIn')}</span>
            </div>
          ))}
        </div>
        <div className="mt-2.5 font-semibold">{missing.length ? k('held') : k('gpa', { value: num(card.termGpa, 2), grade: card.overallGrade })}</div>
        {card.classTeacherRemark?.trim() && <p className="m-0 mt-2 text-text-secondary">{card.classTeacherRemark}</p>}
      </div>
      {remark}
      <Button variant="secondary" className="self-start rounded-full" onClick={onPrint}>
        <Printer className="h-4 w-4" aria-hidden="true" />
        {k('print')}
      </Button>
    </section>
  )
}
