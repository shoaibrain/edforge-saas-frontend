/**
 * The Credit notes band: what is in effect today and for how many students,
 * what is left to apply of what was granted, and what has been applied.
 * Counted from every note of the school; when the read stops at its budget
 * with notes still unread, it says so.
 */
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { PulseBand, PulseSection, StackBar, cn } from '@edforge/ui'
import type { CreditNotesBand as Band } from './credit-note-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'

export interface CreditNotesBandProps {
  band: Band
  todayLabel: string
  money: (n: number) => string
  loading: boolean
  /** The read stopped at its budget with notes unread: the figures are a floor. */
  partial: boolean
  /** A note's quick look offers Apply to this person. */
  applies: boolean
  /** Absent when the user may not create one. */
  onNew?: () => void
  /** The totals did not load: no count or amount is drawn. */
  failed?: boolean
}

export function CreditNotesBand({ band: b, todayLabel, money, loading, partial, applies, onNew, failed }: CreditNotesBandProps) {
  const { t } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`creditNotes.band.${key}`, vals(o))
  const soFar = partial ? ` ${k('soFar')}` : ''
  const applied = b.granted - b.left
  return (
    <PulseBand
      label={t('creditNotes.title')}
      head={
        <>
          <span>
            <b className="font-semibold text-[rgb(var(--text-primary))]">{k('head')}</b> · {todayLabel}
          </span>
          {partial && <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('partial')}</span>}
          <span className="flex-1" />
          {onNew ? (
            <button
              type="button"
              onClick={onNew}
              className={cn('inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))]')}
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[rgb(var(--on-tint)/0.18)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              {t('creditNotes.new')}
            </button>
          ) : (
            <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('creditNotes.approverOnly')}</span>
          )}
        </>
      }
    >
      <PulseSection
        tone="teal"
        label={k('active.label')}
        value={loading ? '—' : num(b.active)}
        unit={failed ? undefined : `${k('active.unit', { count: b.active })}${soFar}`}
        caption={loading ? undefined : [k('active.students', { count: b.students }), b.upcoming > 0 ? k('active.upcoming', { count: b.upcoming }) : ''].filter(Boolean).join(' · ')}
      />
      <PulseSection
        tone="gold"
        label={k('left.label')}
        value={loading ? '—' : money(b.left)}
        unit={failed ? undefined : `${k('left.unit', { granted: money(b.granted) })}${soFar}`}
        caption={!loading && b.left > 0 ? k(applies ? 'left.nudge' : 'left.unapplied', { amount: money(b.left) }) : undefined}
      >
        <StackBar label={k('left.bar', { applied: money(applied), left: money(b.left) })} parts={[{ value: applied, tone: 'done' }, { value: b.left, tone: 'part' }]} />
      </PulseSection>
      <PulseSection
        tone="violet"
        label={k('applied.label')}
        value={loading ? '—' : money(b.applied)}
        unit={failed ? undefined : `${k('applied.unit', { count: b.invoices })}${soFar}`}
        caption={loading ? undefined : k('applied.caption', { applied: b.fullyApplied, ended: b.ended })}
      />
    </PulseBand>
  )
}
