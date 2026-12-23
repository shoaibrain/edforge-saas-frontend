import type { ReactNode } from 'react'
import { CircleCheck, RefreshCw, TriangleAlert, type LucideIcon } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { cn } from '../../utils'
import { buttons, card, sectionTitle, tile } from './styles'
import { useImportNumber } from './number'

export interface AddProgressProps {
  /** "Adding 398 students", or where it stopped. */
  title: string
  done: number
  total: number
  /** "212 of 398 done · about 1 minute left. You can leave this page…" */
  note: string
  /** The connection dropped; nothing was added twice. */
  stopped?: boolean
  /** "Carry on from row 213", when stopped. */
  resume?: { label: string; onSelect: () => void }
  className?: string
}

export function AddProgress({ title, done, total, note, stopped, resume, className }: AddProgressProps) {
  const { t } = useTranslation('common')
  const reduce = useReducedMotion()
  const share = total > 0 ? Math.min(Math.max(done / total, 0), 1) : 0
  return (
    <div className={cn(card, 'p-4 md:p-5', className)} aria-busy={!stopped || undefined}>
      <div className="mb-4 flex items-center gap-3">
        {stopped ? (
          <span aria-hidden="true" className={cn(tile, 'h-8 w-8 rounded-[8px]')}>
            <TriangleAlert className="h-4.5 w-4.5" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'h-4 w-4 rounded-full border-2 border-[rgb(var(--text-secondary))] border-r-transparent',
              reduce ? 'opacity-60' : 'animate-spin',
            )}
          />
        )}
        <b className="text-base leading-6 font-semibold">{title}</b>
      </div>
      <div
        role="progressbar"
        aria-label={t('importKit.add.progress')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="h-2 overflow-hidden rounded-full bg-[rgb(var(--track))]"
      >
        <i
          className="block h-full origin-left rounded-full bg-[rgb(var(--text-secondary))] transition-transform duration-[600ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${share})` }}
        />
      </div>
      <p className="m-0 mt-2.5 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{note}</p>
      {stopped && resume && (
        <button type="button" className={cn(buttons.filled, 'mt-4')} onClick={resume.onSelect}>
          {resume.label}
        </button>
      )}
    </div>
  )
}

const RESULT_ICONS: Record<'done' | 'undone', LucideIcon> = { done: CircleCheck, undone: RefreshCw }

export interface AddResultProps {
  kind?: 'done' | 'undone'
  title: string
  body: ReactNode
  /** Next steps, the first one filled (gray once undone): "See the students", then "Download rows left out". */
  actions?: readonly { label: string; onSelect: () => void }[]
  /**
   * The server can undo this import: today only a students import job
   * (POST /academics/students/import/jobs/{jobId}/undo, which removes the students the job created
   * while nothing hangs off them). IEMIS and staff imports have no undo, so their callers leave it false.
   */
  canUndo?: boolean
  /** Runs the undo; "Undo this import" shows only with canUndo and this. */
  onUndo?: () => void
  className?: string
}

/** What happened, said once, with what to do next. */
export function AddResult({ kind = 'done', title, body, actions, canUndo = false, onUndo, className }: AddResultProps) {
  const { t } = useTranslation('common')
  const Icon = RESULT_ICONS[kind]
  const undo = canUndo && onUndo ? onUndo : undefined
  return (
    <div role="status" className={cn('flex flex-col items-center gap-2.5 px-6 pt-12 pb-12 text-center md:pt-6', className)}>
      <span aria-hidden="true" className="grid h-18 w-18 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]">
        <Icon className="h-10 w-10" strokeWidth={1.5} />
      </span>
      <h2 className={cn(sectionTitle, 'px-0')}>{title}</h2>
      <p className="m-0 max-w-90 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{body}</p>
      {(actions?.length || undo) && (
        <div className="flex flex-wrap justify-center gap-2">
          {actions?.map((a, i) => (
            <button key={a.label} type="button" className={i > 0 ? buttons.plain : kind === 'undone' ? buttons.gray : buttons.filled} onClick={a.onSelect}>
              {a.label}
            </button>
          ))}
          {undo && (
            <button type="button" className={buttons.plain} onClick={undo}>
              {t('importKit.add.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export interface AddOutcomeSection {
  id: string
  /** The section letter when a grade has more than one ("A"). */
  label?: string
  count?: number
  /** "added", "kept", "Removed", "8 not saved". */
  note: string
  tone?: 'neutral' | 'warning'
}

export interface AddOutcomeGroup {
  id: string
  /** The school's own grade name. */
  label: string
  sections: readonly AddOutcomeSection[]
}

/** Beside the result on iPad and desktop: where the records went, grade by grade. */
export function AddOutcome({ title, groups, className }: { title: string; groups: readonly AddOutcomeGroup[]; className?: string }) {
  const n = useImportNumber()
  return (
    <section className={cn('flex flex-col gap-2', className)}>
      <h2 className={sectionTitle}>{title}</h2>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2 p-0">
        {groups.map((g) => {
          const waits = g.sections.some((s) => s.tone === 'warning')
          return (
            <li
              key={g.id}
              className={cn(
                'flex min-h-21 flex-col gap-1.5 rounded-[14px] bg-[rgb(var(--background-secondary))] px-3.5 py-3',
                waits && 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-fg))]',
              )}
            >
              <span className="text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{g.label}</span>
              {g.sections.map((s) => (
                <span key={s.id} className="flex min-h-6 flex-wrap items-center gap-1.5 text-phone-subhead leading-5 tabular-nums">
                  {s.label && <span className="w-4.5 font-semibold text-[rgb(var(--text-secondary))]">{s.label}</span>}
                  {s.count != null && <span className="font-semibold">{n(s.count)}</span>}
                  <span
                    className={cn(
                      s.tone === 'warning' ? 'text-phone-footnote font-semibold text-[rgb(var(--state-warning-fg))]' : 'text-xs leading-4 text-[rgb(var(--text-secondary))]',
                    )}
                  >
                    {s.note}
                  </span>
                </span>
              ))}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Under the commit: "4 rows left out if you add now · Undo for 7 days". The undo part only when the caller has
 * a window from the server; the students import undo API states none today, so callers leave undoDays out.
 */
/** `next`: the columns are matched and the rows come next ("Next: check the rows"). */
export function ImportCommitNote({ leftOut, undoDays, next, className }: { leftOut: number; undoDays?: number; next?: boolean; className?: string }) {
  const { t } = useTranslation('common')
  const n = useImportNumber()
  const parts = [
    next ? t('importKit.add.nextCheck') : null,
    leftOut > 0 ? t('importKit.add.leftOutIfAdd', { count: leftOut, n: n(leftOut) }) : null,
    undoDays ? t('importKit.add.undoFor', { count: undoDays, n: n(undoDays) }) : null,
  ].filter(Boolean)
  if (!parts.length) return null
  return <p className={cn('m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]', className)}>{parts.join(' · ')}</p>
}
