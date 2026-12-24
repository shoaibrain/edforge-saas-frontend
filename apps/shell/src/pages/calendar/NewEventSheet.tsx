/**
 * "New event" on the calendar (design shell/calendar/new-event): the item is
 * drawn between the day's other items while you type. No school, tests and
 * short days are saved by the school year's own write (`holidays.ts`). Where
 * the school has added events, the other kinds are one event on one day, with
 * its times, place, who it is for and notes. The drawn grade audience and
 * family switch wait for the server.
 */
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Megaphone } from 'lucide-react'
import { toast } from 'sonner'
import { useFeature } from '@edforge/api-client/features'
import { dayEventKeys, useDayEvents } from '@edforge/api-client/hooks'
import { IDEMPOTENCY_HEADER, IdempotencyKeys } from '@edforge/api-client/idempotency'
import { useAcadFlag } from '@edforge/abac'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, Drawer, Field, Input, NativeSelect } from '@edforge/ui'
import { Switch, Textarea } from '@edforge/ui/forms'
import { apiPost } from '../../lib/api'
import { DateField, WriteError } from '../academics-setup/year/fields'
import { EVENT_KINDS, closesDays, holidayBody, holidayDraftOf, holidayProblems, useHolidayWrites, type HolidayDraft } from '../academics-setup/year/holidays'
import type { PlanCalendar } from '../academics-setup/year/plan'
import { usePlannerData } from '../academics-setup/year/usePlannerData'

/** "No school" is a school holiday: the days close. */
const YEAR_KINDS = [...EVENT_KINDS, 'school'] as const
/** The kinds "add one event" takes; `event` and `school` here are the year's own words for School event and No school. */
const ADD_KINDS = ['school', 'club', 'drill', 'deadline', 'staff_meeting', 'fees'] as const
type AddKind = (typeof ADD_KINDS)[number]
const ADD_PREFIX = 'add:'

interface NewEvent {
  kind: AddKind
  title: string
  date: string
  isAllDay: boolean
  startTime?: string
  endTime?: string
  location?: string
  notes?: string
  audience: 'whole_school' | 'staff'
}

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
  // Adding one event needs both switches: without the read, the calendar would not show what was added.
  const canAdd = useFeature('acadCalendarAddEvent')
  const canRead = useFeature('acadCalendarEventDetail')
  const detailed = canAdd && canRead
  const [picked, setPicked] = useState<AddKind | null>('school')
  const one = detailed ? picked : null
  const [more, setMore] = useState({ allDay: false, start: '', end: '', location: '', notes: '', staff: false })
  const queryClient = useQueryClient()
  const [keys] = useState(() => new IdempotencyKeys())
  const add = useMutation({
    mutationFn: (body: NewEvent) => apiPost<unknown, NewEvent>(`/schools/${schoolId}/calendar-events`, body, { headers: { [IDEMPOTENCY_HEADER]: keys.keyFor(body) } }),
    onSuccess: (_res, body) => {
      keys.settle(body)
      void queryClient.invalidateQueries({ queryKey: ['calendar'] })
      void queryClient.invalidateQueries({ queryKey: dayEventKeys.day(schoolId, body.date) })
    },
    onError: (error, body) => keys.settle(body, error),
  })
  const set = (patch: Partial<HolidayDraft>) => {
    create.reset()
    add.reset()
    setDraft((d) => ({ ...d, ...patch }))
  }
  const setOne = (patch: Partial<typeof more>) => {
    add.reset()
    setMore((m) => ({ ...m, ...patch }))
  }
  const staffOnly = one === 'staff_meeting' || (one !== 'fees' && more.staff)
  const times = !one || more.allDay ? null : !more.start || !more.end ? 'timesRequired' : more.end <= more.start ? 'timesOrder' : null
  const problems = year ? holidayProblems(draft, year) : []
  const shown = tried ? problems : problems.filter((p) => p.key === 'datesOrder' || p.key === 'outsideYear')
  const name = draft.name.trim()
  const closes = !one && draft.kind === 'school'
  const days = closes && data.ledger && draft.from && !problems.some((p) => p.field === 'dates') ? closesDays(data.ledger, draft, null, data.holidays) : null
  const dayEvents = useDayEvents(schoolId, draft.from, { canRead: !!draft.from })
  const soFar = dayEvents.state === 'ready' ? (dayEvents.data?.items ?? []) : []

  const submit = () => {
    setTried(true)
    // One event has one day, so the year's "ends" rules do not apply to it.
    if (problems.some((p) => !one || p.key !== 'datesOrder') || times) return
    const done = {
      onSuccess: () => {
        toast.success(t('year.event.added', { name }))
        onClose()
      },
    }
    if (!one) return create.mutate(holidayBody(draft), done)
    add.mutate(
      {
        kind: one,
        title: name,
        date: draft.from,
        isAllDay: more.allDay,
        ...(!more.allDay && { startTime: more.start, endTime: more.end }),
        ...(more.location.trim() && { location: more.location.trim() }),
        ...(more.notes.trim() && { notes: more.notes.trim() }),
        audience: staffOnly ? 'staff' : 'whole_school',
      },
      done,
    )
  }
  const kindOptions = [
    ...(detailed ? ADD_KINDS.map((kind) => ({ value: `${ADD_PREFIX}${kind}`, label: t(`newEvent.kinds.${kind}`) })) : []),
    ...YEAR_KINDS.filter((kind) => !detailed || kind !== 'event').map((kind) => ({ value: kind as string, label: kind === 'school' ? t('newEvent.noSchool') : t(`year.holiday.kinds.${kind}`) })),
  ]
  const pickKind = (value: string) => {
    if (value.startsWith(ADD_PREFIX)) {
      create.reset()
      setPicked(value.slice(ADD_PREFIX.length) as AddKind)
    } else {
      setPicked(null)
      set({ kind: value as HolidayDraft['kind'] })
    }
  }

  return (
    <Drawer
      open
      side="left"
      presentation="auto"
      title={t('newEvent.title')}
      closeLabel={t('newEvent.close')}
      onClose={onClose}
      closeDisabled={create.isPending || add.isPending}
      footer={
        year ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
              {days === null ? t('newEvent.shows') : t('year.holiday.closes', { count: days, n: localDigits(String(days), language) })}
            </p>
            <Button className="min-h-11 w-full" onClick={submit} isLoading={create.isPending || add.isPending}>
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
            value={one ? `${ADD_PREFIX}${one}` : draft.kind}
            options={kindOptions}
            onChange={(value) => value && pickKind(value)}
          />
          {one && <Switch label={t('newEvent.allDay')} checked={more.allDay} onChange={(allDay) => setOne({ allDay })} />}
          {/* A moved start takes an end that would fall before it along. */}
          <DateField label={t('newEvent.starts')} value={draft.from} onChange={(from) => set({ from, to: draft.to < from ? from : draft.to })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />
          {!one && <DateField label={t('newEvent.ends')} value={draft.to} onChange={(to) => set({ to })} calendar={calendar} language={language} today={today} invalid={shown.some((p) => p.field === 'dates')} />}
          {one && !more.allDay && (
            <div className="flex gap-3">
              <Field label={t('newEvent.startTime')} required className="flex-1">
                <Input type="time" value={more.start} onChange={(e) => setOne({ start: e.target.value })} className="min-h-11 text-base" />
              </Field>
              <Field label={t('newEvent.endTime')} required className="flex-1">
                <Input type="time" value={more.end} onChange={(e) => setOne({ end: e.target.value })} className="min-h-11 text-base" />
              </Field>
            </div>
          )}
          {tried && times && (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {t(`newEvent.${times}`)}
            </p>
          )}
          {one && (
            <>
              <NativeSelect
                label={t('newEvent.for')}
                required
                disabled={one === 'staff_meeting' || one === 'fees'}
                value={staffOnly ? 'staff' : 'whole_school'}
                options={[{ value: 'whole_school', label: t('newEvent.wholeSchool') }, { value: 'staff', label: t('newEvent.staff') }]}
                onChange={(value) => setOne({ staff: value === 'staff' })}
              />
              <Field label={t('newEvent.where')}>
                <Input value={more.location} maxLength={120} onChange={(e) => setOne({ location: e.target.value })} className="min-h-11 text-base" />
              </Field>
              <Field label={t('newEvent.notes')}>
                <Textarea value={more.notes} maxLength={1000} rows={3} onChange={(e) => setOne({ notes: e.target.value })} />
              </Field>
            </>
          )}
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
          <WriteError error={add.error ?? create.error} />
        </div>
      )}
    </Drawer>
  )
}
