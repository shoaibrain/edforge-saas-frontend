/**
 * Add or edit a holiday or break, or (mode `event`) a school event, monthly
 * test or short day, which keeps the day a school day and closes nothing (S5-02, P-8 screen 5): name, kind, From and
 * To in the school's calendar with the AD day as a hint, and how many
 * school days it closes (from the ledger). A side panel on tablet and
 * desktop, a sheet on the phone. A holiday is a calendar block: renaming it
 * is a PATCH; moving its dates or kind deletes it and creates it again, and
 * if the create fails the original is put back. Deleting asks first (tier 2):
 * its days go back to school days and lose their date bells and single-day
 * changes, and a public holiday it replaced does not come back (#1650). "Who it
 * closes for: Some grades" waits for grade-scoped closures on the server,
 * so every closure is for the whole school.
 */
import { useState } from 'react'
import { useAcadFlag } from '@edforge/abac'
import { Check, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { Button, Drawer, Field, InlineAlert, Input, useConfirm } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { isClosed, type Ledger, type PlanCalendar, type PlanYear } from './plan'
import {
  EVENT_KINDS,
  HOLIDAY_KINDS,
  HolidayReplaceError,
  holidayBody,
  holidayDraftOf,
  holidayProblems,
  spanDays,
  unchanged,
  useHolidayWrites,
  type HolidayDraft,
  type PlanDay,
  type PlanHoliday,
} from './holidays'
import { DateField, WriteError } from './fields'

interface HolidayPanelProps {
  /** `closure` (default): a holiday or break. `event`: an event, monthly test or short day. */
  mode?: 'closure' | 'event'
  schoolId: string
  year: PlanYear
  holiday: PlanDay | null
  /** The year's holidays, so days another closure already closes aren't counted as this one's. */
  holidays: readonly PlanHoliday[]
  ledger: Ledger | undefined
  calendar: PlanCalendar
  language: string
  today: string
  onClose: () => void
}

export function HolidayPanel(props: HolidayPanelProps) {
  return <HolidayForm key={props.holiday?.holidayId ?? 'new'} {...props} />
}

/**
 * School days the closure takes: the ledger's school days in the range, and
 * the days this holiday itself already closes. A day another closure closes
 * (another holiday's block, or a named closure on the day) is not this
 * holiday's, so an edit counts the same date the way an add does (#976 QA P2).
 */
function closesDays(ledger: Ledger, draft: HolidayDraft, holiday: PlanDay | null, holidays: readonly PlanHoliday[]): number {
  const to = draft.to || draft.from
  const was = holiday ? holidayDraftOf(holiday) : null
  const others = holidays.filter((h) => h.holidayId !== holiday?.holidayId)
  const closedByThis = (d: Ledger['days'][number], day: string) =>
    !!was &&
    was.from <= day &&
    day <= was.to &&
    isClosed(d) &&
    (!d.name || d.name === holiday!.name) &&
    !others.some((h) => h.date <= day && day <= (h.endDate ?? h.date))
  return ledger.days.filter((d) => {
    const day = d.date.slice(0, 10)
    if (day < draft.from || day > to) return false
    return d.isInstructionalDay || closedByThis(d, day)
  }).length
}

function HolidayForm({ mode = 'closure', schoolId, year, holiday, holidays, ledger, calendar, language, today, onClose }: HolidayPanelProps) {
  const { t } = useTranslation('calendar')
  const event = mode === 'event'
  const kinds = event ? EVENT_KINDS : HOLIDAY_KINDS
  const k = (key: string) => (event ? `year.event.${key}` : `year.holiday.${key}`)
  const atomicEdit = useAcadFlag('acadCalendarBlockPatch')
  const { create, remove, replace } = useHolidayWrites(schoolId, year.id, atomicEdit)
  const [draft, setDraft] = useState<HolidayDraft>(() => holidayDraftOf(holiday, event ? 'event' : 'federal'))
  const [tried, setTried] = useState(false)
  const { confirm, sheet } = useConfirm()
  const problems = holidayProblems(draft, year)
  const shown = tried ? problems : problems.filter((p) => p.key === 'datesOrder' || p.key === 'outsideYear')
  const busy = create.isPending || remove.isPending || replace.isPending
  const set = (patch: Partial<HolidayDraft>) => {
    create.reset()
    replace.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const name = draft.name.trim()
  const days = !event && ledger && draft.from && !problems.some((p) => p.field === 'dates') ? closesDays(ledger, draft, holiday, holidays) : null
  const replaceError = replace.error instanceof HolidayReplaceError ? replace.error : null

  const submit = () => {
    setTried(true)
    if (problems.length) return
    if (holiday && unchanged(draft, holiday)) return onClose()
    const done = () => {
      toast.success(t(holiday ? 'year.holiday.saved' : k('added'), { name }))
      onClose()
    }
    if (holiday) replace.mutate({ original: holiday, body: holidayBody(draft, holiday) }, { onSuccess: done })
    else create.mutate(holidayBody(draft), { onSuccess: done })
  }
  const del = async () => {
    if (!holiday) return
    const count = spanDays(holiday.date, holiday.endDate)
    const ok = await confirm({
      tier: 2,
      title: t('year.holiday.deleteTitle', { name: holiday.name }),
      body: event ? t('year.event.deleteBody') : t('year.holiday.deleteBody', { count, n: localDigits(String(count), language) }),
      confirmLabel: t(k('deleteConfirm')),
      cancelLabel: t('year.term.keep'),
    })
    if (!ok) return
    remove.mutate(holiday, {
      onSuccess: (res) => {
        const restored = res?.deletedChildren
        const deleted = t('year.holiday.deleted', { name: holiday.name })
        if (typeof restored === 'number' && !event) toast.success(t('year.holiday.daysRestored', { count: restored, n: localDigits(String(restored), language) }), { description: deleted })
        else toast.success(deleted)
        onClose()
      },
    })
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={holiday ? t('year.holiday.editTitle', { name: holiday.name }) : t(k('addTitle'))}
      presentation="auto"
      closeDisabled={busy}
      footer={
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Button className="min-h-11 flex-1" onClick={submit} isLoading={create.isPending || replace.isPending} disabled={remove.isPending}>
              {t('year.holiday.save')}
            </Button>
            {holiday && (
              <Button variant="outline" className="min-h-11 text-[rgb(var(--state-danger-fg))]" onClick={() => void del()} isLoading={remove.isPending} disabled={busy}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t('year.term.delete')}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('year.holiday.name')} required error={shown.some((p) => p.key === 'nameRequired') ? t('year.holiday.problems.nameRequired') : undefined}>
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
        </Field>

        <div role="radiogroup" aria-label={t('year.holiday.kind')} className="flex flex-col gap-2">
          <span aria-hidden="true" className="text-sm font-medium text-[rgb(var(--text-secondary))]">
            {t('year.holiday.kind')}
          </span>
          <div className="flex flex-wrap gap-2">
            {kinds.map((kind) => {
              const on = draft.kind === kind
              return (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set({ kind })}
                  className={cn(
                    'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm',
                    on
                      ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft))] font-semibold text-[rgb(var(--tint-ink))]'
                      : 'border-[rgb(var(--border-primary)/0.55)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))]',
                  )}
                >
                  {on && <Check className="h-4 w-4" aria-hidden="true" />}
                  {t(`year.holiday.kinds.${kind}`)}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <DateField label={t('year.holiday.from')} value={draft.from} onChange={(from) => set({ from })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          <DateField label={t('year.holiday.to')} value={draft.to} onChange={(to) => set({ to })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          {days !== null && (
            <p className="m-0 text-sm tabular-nums text-[rgb(var(--text-secondary))]">{t('year.holiday.closes', { count: days, n: localDigits(String(days), language) })}</p>
          )}
          {shown
            .filter((p) => p.field === 'dates')
            .map((p) => (
              <p key={p.key} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                {t(`year.holiday.problems.${p.key}`)}
              </p>
            ))}
        </div>

        {replaceError ? (
          <>
            <WriteError error={replaceError.failure} />
            <InlineAlert variant={replaceError.outcome === 'unchanged' || replaceError.outcome === 'restored' ? 'info' : 'warning'}>
              {t(`year.holiday.replace.${replaceError.outcome}`, { name: holiday?.name })}
            </InlineAlert>
          </>
        ) : (
          <WriteError error={create.error ?? replace.error ?? remove.error} />
        )}
      </div>
      {sheet}
    </Drawer>
  )
}
