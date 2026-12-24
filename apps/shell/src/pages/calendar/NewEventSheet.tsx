/**
 * "New event" on the calendar (design shell/calendar/new-event): the item is
 * drawn between the day's other items while you type. Saving is the school
 * year's own (`holidays.ts`), so an event is written one way. The server keeps
 * a title, a kind and dates: the drawn time, audience, place and family switch
 * wait for it.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Megaphone } from 'lucide-react'
import { toast } from 'sonner'
import { useDayEvents } from '@edforge/api-client/hooks'
import { useAcadFlag } from '@edforge/abac'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, Drawer, Field, Input, NativeSelect } from '@edforge/ui'
import { DateField, WriteError } from '../academics-setup/year/fields'
import { EVENT_KINDS, closesDays, holidayBody, holidayDraftOf, holidayProblems, useHolidayWrites, type HolidayDraft } from '../academics-setup/year/holidays'
import type { PlanCalendar } from '../academics-setup/year/plan'
import { usePlannerData } from '../academics-setup/year/usePlannerData'

/** "No school" is a school holiday: the days close. */
const KINDS = [...EVENT_KINDS, 'school'] as const

const weekdayOf = (iso: string, language: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(language === 'ne' ? 'ne-NP' : 'en-US', { weekday: 'long', timeZone: 'UTC' })

export function NewEventSheet({ schoolId, onClose }: { schoolId: string; onClose: () => void }) {
  const { t, i18n } = useTranslation('calendar')
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  const navigate = useNavigate()
  const { today, calendar: workspaceCalendar } = useSchoolDate()
  const calendar: PlanCalendar = workspaceCalendar === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const data = usePlannerData(schoolId, calendar, undefined)
  const year = data.year && data.year.status !== 'completed' && data.year.status !== 'archived' ? data.year : null
  const { create } = useHolidayWrites(schoolId, year?.id ?? '', useAcadFlag('acadCalendarBlockPatch'))
  const [draft, setDraft] = useState<HolidayDraft>(() => ({ ...holidayDraftOf(null, 'event'), from: today, to: today }))
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<HolidayDraft>) => {
    create.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const problems = year ? holidayProblems(draft, year) : []
  const shown = tried ? problems : problems.filter((p) => p.key === 'datesOrder' || p.key === 'outsideYear')
  const name = draft.name.trim()
  const closes = draft.kind === 'school'
  const days = closes && data.ledger && draft.from && !problems.some((p) => p.field === 'dates') ? closesDays(data.ledger, draft, null, data.holidays) : null
  const dayEvents = useDayEvents(schoolId, draft.from, { canRead: !!draft.from })
  const soFar = dayEvents.state === 'ready' ? (dayEvents.data?.items ?? []) : []

  const submit = () => {
    setTried(true)
    if (problems.length) return
    create.mutate(holidayBody(draft), {
      onSuccess: () => {
        toast.success(t('year.event.added', { name }))
        onClose()
      },
    })
  }

  return (
    <Drawer
      open
      side="left"
      presentation="auto"
      title={t('newEvent.title')}
      closeLabel={t('newEvent.close')}
      onClose={onClose}
      closeDisabled={create.isPending}
      footer={
        year ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
              {days === null ? t('newEvent.shows') : t('year.holiday.closes', { count: days, n: localDigits(String(days), language) })}
            </p>
            <Button className="min-h-11 w-full" onClick={submit} isLoading={create.isPending}>
              {t('newEvent.add')}
            </Button>
          </div>
        ) : undefined
      }
    >
      {data.isLoading ? (
        <div aria-busy="true" className="min-h-40" />
      ) : !year ? (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{data.error ? t('year.loadFailed') : t('newEvent.noYear')}</p>
          <Button variant="secondary" className="min-h-11" onClick={data.error ? data.retry : () => void navigate({ to: '/academics/setup/year' })}>
            {data.error ? t('error.retry') : t('year.title')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Field label={t('newEvent.name')} required error={shown.some((p) => p.key === 'nameRequired') ? t('year.holiday.problems.nameRequired') : undefined}>
            <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} className="min-h-11 text-base" />
          </Field>
          <NativeSelect
            label={t('year.holiday.kind')}
            required
            value={draft.kind}
            options={KINDS.map((kind) => ({ value: kind, label: kind === 'school' ? t('newEvent.noSchool') : t(`year.holiday.kinds.${kind}`) }))}
            onChange={(kind) => kind && set({ kind: kind as HolidayDraft['kind'] })}
          />
          {/* A moved start takes an end that would fall before it along. */}
          <DateField label={t('newEvent.starts')} value={draft.from} onChange={(from) => set({ from, to: draft.to < from ? from : draft.to })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          <DateField label={t('newEvent.ends')} value={draft.to} onChange={(to) => set({ to })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          {shown
            .filter((p) => p.field === 'dates')
            .map((p) => (
              <p key={p.key} role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
                {t(`year.holiday.problems.${p.key}`)}
              </p>
            ))}
          {draft.from && (
            <section aria-label={t('newEvent.soFar', { day: weekdayOf(draft.from, language) })} className="rounded-xl bg-[rgb(var(--background-tertiary))] p-3 text-sm">
              <h3 className="m-0 mb-1 text-sm font-semibold text-[rgb(var(--text-secondary))]">{t('newEvent.soFar', { day: weekdayOf(draft.from, language) })}</h3>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {soFar.map((e) => (
                  <li key={e.eventKey} className="px-2 py-1">
                    {e.description}
                  </li>
                ))}
                <li className="flex items-center gap-2 rounded-lg border border-dashed border-[rgb(var(--tint))] px-2 py-1 font-semibold">
                  <Megaphone className="h-4 w-4 flex-none" aria-hidden="true" />
                  {name || t('newEvent.title')}
                </li>
              </ul>
            </section>
          )}
          <WriteError error={create.error} />
        </div>
      )}
    </Drawer>
  )
}
