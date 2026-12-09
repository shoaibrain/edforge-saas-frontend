/**
 * Add or edit a term and its exam week (S5-01, P-8 screen 4): a side panel
 * on tablet and desktop, so the planner stays in view, and a sheet on the
 * phone. BS dates with the AD day as a hint; the term's school days count
 * live from the ledger. Overlaps and dates outside the year are refused
 * before the write; the server's own refusal (a 409) shows in the panel.
 * Delete term is refused while the term has exams or marks: the panel says
 * so plainly and the term stays.
 */
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Button, Drawer, Field, InlineAlert, Input } from '@edforge/ui'
import { schoolDaysBetween, type Ledger, type PlanCalendar, type PlanTerm, type PlanYear } from './plan'
import { draftOf, termInUse, termProblems, useTermWrites, type TermDraft, type TermProblem } from './terms'
import { DateField, WriteError } from './fields'

interface TermPanelProps {
  schoolId: string
  year: PlanYear
  /** The term being edited, or null to add one. */
  term: PlanTerm | null
  terms: PlanTerm[]
  ledger: Ledger | undefined
  calendar: PlanCalendar
  language: string
  today: string
  onClose: () => void
}

export function TermPanel(props: TermPanelProps) {
  // Keyed so each term opens on its own saved values.
  return <TermForm key={props.term?.id ?? 'new'} {...props} />
}

function TermForm({ schoolId, year, term, terms, ledger, calendar, language, today, onClose }: TermPanelProps) {
  const { t } = useTranslation('calendar')
  const { save, remove } = useTermWrites(schoolId, year.id)
  const [draft, setDraft] = useState<TermDraft>(() => draftOf(term))
  const [tried, setTried] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const others = terms.filter((x) => x.id !== term?.id)
  const problems = termProblems(draft, others, year)
  const shown = tried ? problems : problems.filter((p) => p.key === 'datesOrder' || p.key === 'overlap' || p.key === 'outsideYear' || p.key === 'examOrder' || p.key === 'examOutside')
  const busy = save.isPending || remove.isPending
  const set = (patch: Partial<TermDraft>) => {
    save.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const days = ledger && draft.start && draft.end && draft.start <= draft.end ? schoolDaysBetween(ledger, draft.start, draft.end) : null
  const inUse = remove.error ? termInUse(remove.error) : null
  const text = (p: TermProblem) => t(`year.term.problems.${p.key}`, p.key === 'overlap' ? { term: p.term } : undefined)

  const submit = () => {
    setTried(true)
    if (problems.length) return
    save.mutate(
      { term, draft, terms },
      {
        onSuccess: () => {
          toast.success(t(term ? 'year.term.saved' : 'year.term.added', { name: draft.name.trim() }))
          onClose()
        },
      },
    )
  }
  const del = () => {
    if (!term) return
    remove.mutate(term, {
      onSuccess: () => {
        toast.success(t('year.term.deleted', { name: term.name }))
        onClose()
      },
      onError: () => setConfirmDelete(false),
    })
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={term ? t('year.term.editTitle', { name: term.name }) : t('year.term.addTitle')}
      presentation="auto"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          {confirmDelete && term && (
            <div role="group" aria-label={t('year.term.deleteTitle', { name: term.name })} className="flex flex-wrap items-center gap-2">
              <span className="flex-1 text-sm text-[rgb(var(--text-primary))]">{t('year.term.deleteTitle', { name: term.name })}</span>
              <Button variant="danger" className="min-h-11" onClick={del} isLoading={remove.isPending}>
                {t('year.term.deleteConfirm')}
              </Button>
              <Button variant="ghost" className="min-h-11" onClick={() => setConfirmDelete(false)} disabled={busy}>
                {t('year.term.keep')}
              </Button>
            </div>
          )}
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={submit} isLoading={save.isPending} disabled={remove.isPending}>
              {t('year.term.save')}
            </Button>
            {term && !confirmDelete && (
              <Button variant="outline" className="min-h-11 text-[rgb(var(--state-danger-fg))]" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('year.term.delete')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('year.term.name')} required error={shown.find((p) => p.field === 'name') ? text(shown.find((p) => p.field === 'name')!) : undefined}>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
        </Field>

        <div className="flex flex-col gap-3">
          <DateField label={t('year.term.starts')} value={draft.start} onChange={(start) => set({ start })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          <DateField label={t('year.term.ends')} value={draft.end} onChange={(end) => set({ end })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          {days !== null && (
            <p className="m-0 text-sm tabular-nums text-[rgb(var(--text-secondary))]">{t('schoolDays', { count: days, n: localDigits(String(days), language) })}</p>
          )}
          {shown.filter((p) => p.field === 'dates').map((p) => (
            <p key={p.key} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {text(p)}
            </p>
          ))}
        </div>

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-base font-semibold text-[rgb(var(--text-primary))]">{t('year.term.examWeek')}</legend>
          <div className="flex flex-wrap gap-3">
            <DateField label={t('year.term.examFrom')} value={draft.examStart} onChange={(examStart) => set({ examStart })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'exam')} />
            <DateField label={t('year.term.examTo')} value={draft.examEnd} onChange={(examEnd) => set({ examEnd })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'exam')} />
          </div>
          {shown.filter((p) => p.field === 'exam').map((p) => (
            <p key={p.key} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {text(p)}
            </p>
          ))}
        </fieldset>

        {inUse && term ? (
          <InlineAlert variant="warning" title={t(`year.term.${inUse}`, { name: term.name })}>
            {t('year.term.kept')}
          </InlineAlert>
        ) : (
          <WriteError error={save.error ?? remove.error} />
        )}
      </div>
    </Drawer>
  )
}
