/**
 * The drawn term sheet of the School year settings page (shell-settings-school-year,
 * states term, add, invalid, delete, in-use, save-error): the name, its days and its
 * exam days. The server says a term is in use only when a delete is refused.
 */
import { useId, useState, type ReactNode } from 'react'
import { CircleAlert, Info, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { cn, DateInput, Drawer } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'
import { EditableValue, Group, Row } from '@/pages/v2/calendar/new-event/Row'
import { monthDayText, weekdayDay } from './dayText'
import { schoolDaysBetween, type Ledger, type PlanCalendar, type PlanTerm, type PlanYear } from './plan'
import { draftOf, termInUse, termProblems, useTermWrites, writeErrorKey, type TermDraft, type TermProblem } from './terms'

export interface TermSheetProps {
  schoolId: string
  year: PlanYear
  yearName: string
  /** The term being changed, or null to add one. */
  term: PlanTerm | null
  terms: PlanTerm[]
  ledger: Ledger | undefined
  calendar: PlanCalendar
  language: string
  today: string
  onClose: () => void
}

/** "Spring term" inside a sentence: "spring term". */
const inSentence = (name: string) => name.charAt(0).toLocaleLowerCase() + name.slice(1)

function Foot({ id, bad, children }: { id?: string; bad?: boolean; children: ReactNode }) {
  return (
    <p id={id} role={bad ? 'alert' : undefined} className={cn('mx-3.5 mt-1.5 mb-0 flex items-start gap-1.5 text-phone-footnote leading-4.5', bad ? 'text-state-danger-fg' : 'text-text-secondary')}>
      {bad && <CircleAlert aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" strokeWidth={1.75} />}
      {children}
    </p>
  )
}

export function TermSheet({ schoolId, year, yearName, term, terms, ledger, calendar, language, today, onClose }: TermSheetProps) {
  const { t } = useTranslation('calendar')
  const ids = useId()
  const { save, remove } = useTermWrites(schoolId, year.id)
  const [draft, setDraft] = useState<TermDraft>(() => draftOf(term))
  const [asking, setAsking] = useState(false)
  const said = { calendar, language }
  const others = terms.filter((x) => x.id !== term?.id)
  const problems = termProblems(draft, others, year)
  // A value still missing only keeps the button off; a wrong one is said beside its rows.
  const wrong = problems.filter((p) => p.key !== 'nameRequired' && p.key !== 'datesRequired' && p.key !== 'examBoth')
  const datesBad = wrong.find((p) => p.field === 'dates')
  const examBad = wrong.find((p) => p.field === 'exam')
  const busy = save.isPending || remove.isPending
  const ready = problems.length === 0
  const inUse = remove.error ? termInUse(remove.error) : null
  const set = (patch: Partial<TermDraft>) => {
    save.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }

  const text = (p: TermProblem) => {
    if (p.key !== 'overlap') return t(`year.term.problems.${p.key}`)
    const clash = others.find((o) => o.name === p.term)!
    const before = clash.start <= draft.start
    return t(before ? 'year.sheet.startsBefore' : 'year.sheet.endsAfter', {
      term: inSentence(clash.name),
      date: monthDayText(before ? clash.end : clash.start, said),
    })
  }

  const failure = (() => {
    const error = save.error ?? (inUse ? null : remove.error)
    if (!error) return null
    const { key, message } = writeErrorKey(error)
    if (key === 'failed' && !message) {
      return (
        <>
          <b className="font-semibold">{t(save.error ? 'year.sheet.couldNotSave' : 'year.sheet.couldNotDelete', { name: inSentence(term?.name ?? draft.name.trim()) })}</b> {t('year.sheet.nothingChanged')}
        </>
      )
    }
    return message ?? t(`year.write.${key}`)
  })()

  const submit = () => {
    if (!ready || busy) return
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
    if (!term || busy) return
    remove.mutate(term, {
      onSuccess: () => {
        toast.success(t('year.term.deleted', { name: term.name }))
        onClose()
      },
      onError: () => setAsking(false),
    })
  }

  const alert = failure && (
    <p role="alert" className="m-0 flex items-start gap-1.5 text-sm leading-5 text-state-danger-fg">
      <CircleAlert aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
      <span>{failure}</span>
    </p>
  )

  const days = ledger && draft.start && draft.end && draft.start <= draft.end ? schoolDaysBetween(ledger, draft.start, draft.end) : null
  const subtitle = term
    ? [days === null ? null : t('schoolDays', { count: days, n: localDigits(String(days), language) }), term.start <= today && today <= term.end ? t('year.drawn.now') : null].filter(Boolean).join(' · ')
    : yearName

  const dateRow = (label: string, key: 'start' | 'end' | 'examStart' | 'examEnd', placeholder: string, bad: string | undefined) => (
    <Row name={label} id={calendar === 'bikram_sambat' ? `${ids}-${key}` : undefined}>
      {calendar === 'bikram_sambat' ? (
        <DateInput id={`${ids}-${key}`} value={draft[key]} onChange={(value) => set({ [key]: value })} calendarSystem={calendar} today={today} className="[&>button]:min-h-11 [&>input]:min-h-11" />
      ) : (
        <EditableValue
          shown={draft[key] ? weekdayDay(draft[key], said) : placeholder}
          faint={!draft[key]}
          invalid={bad}
          fields={[{ label, type: 'date', value: draft[key], onValue: (value) => set({ [key]: value }) }]}
        />
      )}
    </Row>
  )

  const deleting = asking && term
  return (
    <Drawer
      open
      onClose={onClose}
      title={deleting ? t('year.term.deleteTitle', { name: inSentence(term.name) }) : term ? term.name : t('year.term.addTitle')}
      description={deleting ? undefined : subtitle || undefined}
      closeLabel={t('year.sheet.close')}
      presentation="auto"
      panelElement="div"
      sheetHeight="auto"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          {alert}
          {deleting ? (
            <>
              <button type="button" className="ef-btn touch bg-action-danger-bg text-on-tint" aria-busy={remove.isPending || undefined} onClick={del}>
                {remove.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
                {t('year.term.deleteConfirm')}
              </button>
              <button type="button" className="ef-btn gray touch" disabled={busy} onClick={() => setAsking(false)}>
                {t('year.sheet.keep')}
              </button>
            </>
          ) : (
            <button type="button" className="ef-btn filled touch" aria-disabled={!ready || undefined} aria-busy={save.isPending || undefined} onClick={submit}>
              {save.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
              {failure ? t('year.sheet.tryAgain') : term ? t('year.sheet.save') : t('year.sheet.add')}
            </button>
          )}
        </div>
      }
    >
      {deleting ? (
        <p className="m-0 text-base leading-6 text-text-primary">{t('year.sheet.deleteText', { from: monthDayText(term.start, said), to: monthDayText(term.end, said) })}</p>
      ) : (
        <div className="flex flex-col gap-3 text-text-primary">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${ids}-name`} className="text-phone-footnote font-semibold leading-4.5 text-text-secondary">
              {t('year.term.name')}
            </label>
            <PlainInput
              id={`${ids}-name`}
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              className="min-h-12 w-full rounded-[var(--radius-md)] bg-background-primary px-3.5 py-2.5 text-phone-body font-semibold leading-6 text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-tint"
            />
          </div>

          {inUse && term && (
            <div role="status" className="flex items-start gap-2.5 rounded-[var(--radius-md)] bg-state-warning-bg px-3.5 py-3 text-sm leading-5">
              <Info aria-hidden="true" className="mt-0.5 h-4.5 w-4.5 flex-none text-state-warning-fg" strokeWidth={1.75} />
              {inUse === 'inUse' ? (
                <span>
                  <b className="font-semibold">{t('year.sheet.cannotDelete', { name: term.name })}</b> {t('year.sheet.hasExams')}
                </span>
              ) : (
                <span>
                  {t('year.term.unchecked', { name: term.name })} {t('year.term.kept')}
                </span>
              )}
            </div>
          )}

          <div>
            <Group>
              {dateRow(t('year.term.starts'), 'start', t('year.sheet.chooseDay'), datesBad ? `${ids}-dates` : undefined)}
              {dateRow(t('year.term.ends'), 'end', t('year.sheet.chooseDay'), datesBad?.key === 'datesOrder' ? `${ids}-dates` : undefined)}
            </Group>
            {datesBad ? (
              <Foot id={`${ids}-dates`} bad>
                {text(datesBad)}
              </Foot>
            ) : (
              !term && <Foot>{t('year.sheet.inside', { from: monthDayText(year.startDate.slice(0, 10), said), to: monthDayText(year.endDate.slice(0, 10), said) })}</Foot>
            )}
          </div>

          <section aria-labelledby={`${ids}-exams`}>
            <h3 id={`${ids}-exams`} className="mt-0 mb-1 text-phone-footnote font-semibold leading-4.5 tracking-normal text-text-secondary">
              {t('year.sheet.examDays')}
            </h3>
            <Group>
              {dateRow(t('year.term.examFrom'), 'examStart', t('year.sheet.optional'), examBad ? `${ids}-exam` : undefined)}
              {dateRow(t('year.term.examTo'), 'examEnd', t('year.sheet.optional'), examBad ? `${ids}-exam` : undefined)}
            </Group>
            {examBad ? (
              <Foot id={`${ids}-exam`} bad>
                {text(examBad)}
              </Foot>
            ) : (
              term && !inUse && !datesBad && <Foot>{t('year.sheet.examsOutside')}</Foot>
            )}
          </section>

          {term && !inUse && (
            <p className="m-0">
              <button type="button" className="ef-tlink mx-0! px-0! text-phone-subhead! leading-[1.35] font-semibold! text-state-danger-fg!" disabled={busy} onClick={() => setAsking(true)}>
                {t('year.sheet.deleteThis')}
              </button>
            </p>
          )}
        </div>
      )}
    </Drawer>
  )
}
