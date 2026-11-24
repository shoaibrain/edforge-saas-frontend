/**
 * Finalize a term — a Progress page step (?mode=finalize&term=). Checks the
 * marks first (blank marks, students with none, below the pass mark), lists
 * the grades that will be posted, says what finalizing does, and asks for a
 * confirm before the danger button works. Unfinalize on the marks card
 * reopens the term.
 */
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Check, CircleAlert, Lock } from 'lucide-react'
import { Button, Checkbox, cn } from '@edforge/ui'
import { UserAvatar } from '../../../common/UserAvatar'
import { gradeKeys } from '../../../../hooks/useGrades'
import { bulkFinalizeGrades } from '../../../../services/academics.service'
import { gradeRefusal } from '../../../../lib/grade-refusals'
import { longDate } from '../../../../lib/school-date'
import type { MarkRow } from '../../../../lib/progress'
import { finalizeSummary } from '../../../../lib/progress-steps'
import { addDays } from '../../../../lib/progress'
import { finalizeWindowOpen } from '../../../../lib/school/marks'

type Translate = (key: string, values?: Record<string, unknown>) => string

const SHOW = 8

export interface FinalizeStepProps {
  sectionId: string
  schoolId: string
  termId: string
  termName: string
  gradesDue: string | null
  termEnd: string | null
  today: string
  classroomName: string
  markRows: MarkRow[]
  passMark: number | null
  /** A pre-primary classroom while pre-primary is not judged: no letter, pass or fail. */
  unjudged?: boolean
  calendar: string
  /** Offered only to those who may record marks. */
  onRecordMarks?: () => void
  onDone: () => void
  t: Translate
}

interface Outcome {
  finalized: number
  failed: Array<{ name: string; reason: string }>
}

export function FinalizeStep({ sectionId, schoolId, termId, termName, gradesDue, termEnd, today, classroomName, markRows, passMark, unjudged = false, calendar, onRecordMarks, onDone, t }: FinalizeStepProps) {
  const queryClient = useQueryClient()
  const summary = finalizeSummary(markRows)
  // The school-wide rule: three weeks before grades are due, else two before the term ends.
  const windowOpen = finalizeWindowOpen({ gradesDueDate: gradesDue ?? undefined, endDate: termEnd ?? undefined }, today)
  const opensOn = gradesDue ? addDays(gradesDue.slice(0, 10), -21) : termEnd ? addDays(termEnd.slice(0, 10), -14) : null
  const [confirmed, setConfirmed] = useState(false)
  const [all, setAll] = useState(false)
  const [running, setRunning] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nameOf = (id: string) => markRows.find((r) => r.studentId === id)?.name ?? id

  const run = async () => {
    setRunning(true)
    setError(null)
    try {
      const res = await bulkFinalizeGrades({ sectionId, termId, schoolId })
      setOutcome({ finalized: res.finalized, failed: (res.errors ?? []).map((e) => ({ name: nameOf(e.studentId), reason: e.error })) })
      await queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
    } catch (err) {
      setError(gradeRefusal(err, t, nameOf).text)
    } finally {
      setRunning(false)
    }
  }

  const back = (
    <div>
      <button type="button" onClick={onDone} disabled={running} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline disabled:opacity-50">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('classrooms.progress.backToProgress')}
      </button>
    </div>
  )

  if (outcome) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <section aria-labelledby="fin-done" className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-6">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]" aria-hidden="true"><Check className="h-5 w-5" /></span>
          <h2 id="fin-done" className="text-xl font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.finalize.done', { count: outcome.finalized, term: termName })}</h2>
          {outcome.failed.length > 0 && (
            <div className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
              <b className="font-semibold">{t('classrooms.progress.finalize.failed', { count: outcome.failed.length })}</b>
              <ul className="list-disc pl-5">
                {outcome.failed.map((f) => <li key={f.name}>{f.name}: {f.reason}</li>)}
              </ul>
              <Button variant="outline" size="sm" onClick={() => void run()} isLoading={running} className="self-start">{t('classrooms.progress.finalize.tryAgain')}</Button>
            </div>
          )}
          <Button variant="outline" onClick={onDone} className="self-start">{t('classrooms.progress.backToProgress')}</Button>
        </section>
      </div>
    )
  }

  const ready = summary.ready
  const list = all ? ready : ready.slice(0, SHOW)
  const blankNames = summary.withBlanks.map((r) => r.name)

  return (
    <div className="flex flex-col gap-5">
      {back}
      <section aria-labelledby="fin-h" className="mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
        <div className="flex items-center gap-3 border-b border-[rgb(var(--border-secondary))] px-6 py-5">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]" aria-hidden="true"><Lock className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h2 id="fin-h" className="text-xl font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.progress.finalize.title', { term: termName })}</h2>
            <p className="text-sm text-[rgb(var(--text-secondary))]">
              {t('classrooms.progress.finalize.subtitle', { classroom: classroomName })}
              {gradesDue ? ` ${t('classrooms.progress.finalize.due', { date: longDate(gradesDue, calendar) })}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-[rgb(var(--border-secondary))] px-6 py-5">
          <Step n={1} label={t('classrooms.progress.finalize.check')} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Count big={ready.length} label={t('classrooms.progress.finalize.ready')} />
            <Count big={summary.noMarks.length} label={t('classrooms.progress.finalize.noMarks')} />
            <Count big={summary.alreadyFinal.length} label={t('classrooms.progress.finalize.alreadyFinal')} />
          </div>
          {blankNames.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>
                <b className="font-semibold">{t('classrooms.progress.finalize.blanks', { count: blankNames.length, names: blankNames.slice(0, 5).join(', ') + (blankNames.length > 5 ? ` +${blankNames.length - 5}` : '') })}</b>{' '}
                {t('classrooms.progress.finalize.blanksBody')}
                {onRecordMarks && (
                  <>
                    {' '}
                    <button type="button" onClick={onRecordMarks} className="font-semibold underline">{t('classrooms.progress.finalize.blanksAction')}</button>
                  </>
                )}
              </span>
            </div>
          )}
          {!windowOpen && opensOn && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[rgb(var(--state-info-bg))] px-4 py-3 text-sm text-[rgb(var(--state-info-fg))]">
              <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>{t('classrooms.progress.finalize.notOpen', { date: longDate(opensOn, calendar) })}</span>
            </div>
          )}
          {passMark !== null && summary.below > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[rgb(var(--state-danger-bg))] px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
              <CircleAlert className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <b className="font-semibold">{t('classrooms.progress.finalize.below', { count: summary.below, total: ready.length, mark: passMark })}</b>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-b border-[rgb(var(--border-secondary))] px-6 py-5">
          <Step n={2} label={t('classrooms.progress.finalize.posted')} />
          {ready.length === 0 ? (
            <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.finalize.nothing')}</p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">{t('classrooms.progress.finalize.posted')}</caption>
              <thead>
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                  <th scope="col" className="py-2">{t('classrooms.people.col.student')}</th>
                  <th scope="col" className="py-2">{t('classrooms.progress.lens.term')}</th>
                  <th scope="col" className="py-2">{t('classrooms.progress.lens.letter')}</th>
                  <th scope="col" className="py-2">{t('classrooms.progress.finalize.result')}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.studentId} className="border-t border-[rgb(var(--border-secondary))]">
                    <th scope="row" className="py-2 font-normal">
                      <span className="flex items-center gap-2.5">
                        <UserAvatar userId={r.studentId} userName={r.name} size="sm" />
                        <span className="font-semibold text-[rgb(var(--text-primary))]">{r.name}</span>
                      </span>
                    </th>
                    <td className="py-2 font-semibold tabular-nums text-[rgb(var(--text-primary))]">{r.term ? `${r.term.percent}%` : '—'}</td>
                    <td className={cn('py-2 font-semibold', r.belowPass ? 'text-[rgb(var(--crayon-red-ink))]' : 'text-[rgb(var(--text-primary))]')}>{unjudged ? '—' : r.term?.letter || '—'}</td>
                    <td className="py-2">
                      <span className={cn('inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold', r.belowPass ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]')}>
                        {unjudged ? t('classrooms.progress.notJudged') : r.belowPass ? t('classrooms.progress.finalize.belowPass') : t('classrooms.progress.finalize.pass')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {ready.length > SHOW && (
            <Button variant="ghost" size="sm" onClick={() => setAll((v) => !v)} className="self-center">
              {all ? t('classrooms.progress.finalize.showFewer') : t('classrooms.progress.finalize.showAll', { count: ready.length })}
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-2.5 border-b border-[rgb(var(--border-secondary))] px-6 py-5 text-sm">
          <Step n={3} label={t('classrooms.progress.finalize.what')} />
          <Line ok text={t('classrooms.progress.finalize.what1', { term: termName })} />
          <Line ok text={t('classrooms.progress.finalize.what2')} />
          <Line text={t('classrooms.progress.finalize.what3')} />
          <Checkbox checked={confirmed} onChange={() => setConfirmed((v) => !v)} label={t('classrooms.progress.finalize.confirm')} disabled={ready.length === 0 || !windowOpen} />
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-[rgb(var(--background-primary))] px-6 py-4">
          <Button variant="danger" onClick={() => void run()} disabled={!confirmed || running || ready.length === 0 || !windowOpen} isLoading={running}>
            {t('classrooms.progress.finalize.go', { count: ready.length })}
          </Button>
          <Button variant="ghost" onClick={onDone} disabled={running}>{t('classrooms.actions.cancel')}</Button>
          <span className="flex-1" />
          {error ? (
            <span role="alert" className="text-sm font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.finalize.error', { reason: error })}</span>
          ) : (
            !confirmed && ready.length > 0 && windowOpen && <span className="text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.finalize.tick')}</span>
          )}
        </div>
      </section>
    </div>
  )
}

function Step({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-[rgb(var(--crayon-violet-soft))] text-xs font-bold text-[rgb(var(--crayon-violet-ink))]" aria-hidden="true">{n}</span>
      <h3 className="font-semibold text-[rgb(var(--text-primary))]">{label}</h3>
    </div>
  )
}

function Count({ big, label }: { big: number; label: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3">
      <span className="text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{big}</span>
      <span className="text-sm text-[rgb(var(--text-secondary))]">{label}</span>
    </div>
  )
}

function Line({ ok, text }: { ok?: boolean; text: string }) {
  return (
    <p className="flex items-start gap-2 text-[rgb(var(--text-primary))]">
      <span aria-hidden="true" className={cn('font-bold', ok ? 'text-[rgb(var(--crayon-teal-ink))]' : 'text-[rgb(var(--state-danger-fg))]')}>{ok ? '✓' : '!'}</span>
      <span>{text}</span>
    </p>
  )
}
