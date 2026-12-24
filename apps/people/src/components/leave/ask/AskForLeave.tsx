/**
 * Ask for leave: one panel (a sheet on a phone) over My leave. Which leave, which
 * days, how much of the day and why; the line over the button says who decides.
 * A day the school is closed is named and never counted.
 */
import { useId, useMemo, useState, type ReactNode } from 'react'
import { Calendar, TriangleAlert } from 'lucide-react'
import type { LeaveType } from '@aibrains/shared-types'
import { Trans, useTranslation } from '@edforge/i18n'
import { useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { DateInput, Drawer, FootError, Segmented, useHigToast, useOnlineStatus } from '@edforge/ui'
import { ChoiceChips, Field, Input, PlainTextarea } from '@edforge/ui/forms'
import { useAskLeave } from '../../../hooks/useAskLeave'
import { useSchoolClosures, useSchoolDays } from '../../../hooks/usePeopleData'
import { ASK_TYPES, addDays, askBody, askedDays, dayPresets, daysProblem, leaveTypeKey, weekdayOf, type AskLength, type Days } from '../../../lib/people'
import { useLeaveWords } from '../leave-words'

type Pick = 'tomorrow' | 'end' | 'week' | 'dates'
const LENGTHS = [['full_day', 'full'], ['half_day_am', 'morning'], ['half_day_pm', 'afternoon']] as const
const FIELD = 'mb-4 flex flex-col gap-1.5'

function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="ef-ferr m-0">
      <TriangleAlert aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

/** One day, in the school's calendar: the device's own date field, or the Bikram Sambat picker. */
function DayField({ label, value, min, invalid, onChange }: { label: string; value: string; min: string; invalid: boolean; onChange: (day: string) => void }) {
  const { calendar, today } = useSchoolDate()
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{label}</label>
      {calendar === 'bikram_sambat' ? (
        <DateInput id={id} value={value} onChange={onChange} calendarSystem={calendar} today={today} />
      ) : (
        <Input id={id} type="date" value={value} min={min} invalid={invalid} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  )
}

export function AskForLeave({ open, onClose, onAsked, schoolId, staffId, principal }: {
  open: boolean
  onClose: () => void
  /** The request that was sent, or undefined once it is taken back. */
  onAsked: (leaveId: string | undefined) => void
  schoolId: string
  staffId: string
  principal: string
}) {
  const { t, i18n } = useTranslation('people')
  const { today, format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const online = useOnlineStatus()
  const toast = useHigToast()
  const { n, dates } = useLeaveWords()
  const schoolDays = useSchoolDays(schoolId)
  const { state, send, takeBack } = useAskLeave(staffId)
  const ids = useId()

  const [type, setType] = useState<LeaveType>()
  const [pick, setPick] = useState<Pick>()
  const [picked, setPicked] = useState<Days>({ from: '', to: '' })
  const [length, setLength] = useState<AskLength>('full_day')
  const [reason, setReason] = useState('')
  const [tried, setTried] = useState(false)

  const presets = useMemo(() => dayPresets(today, schoolDays), [today, schoolDays])
  const days = pick === 'dates' ? picked : pick && presets[pick]
  const problem = daysProblem(days, today)
  // The presets share one read of the calendar, so choosing between them never waits.
  const span = pick === 'dates' && !problem ? picked : { from: today, to: addDays(today, 13 - weekdayOf(today)) }
  const closed = useSchoolClosures(schoolId, span.from, span.to, open)
  const checking = closed.isPending && closed.fetchStatus !== 'paused'
  const unchecked = !closed.data && !checking

  const closures = useMemo(() => new Map((closed.data ?? []).map((c) => [c.day, c.name])), [closed.data])
  const counted = days && !problem && !checking ? askedDays(days, schoolDays, closures) : undefined
  const half = length !== 'full_day'
  const ready = !!type && !!counted
  const openCount = counted?.open.length ?? 0
  const dayError = problem && problem !== 'missing' ? problem : counted && openCount === 0 ? 'closed' : undefined
  const halfError = half && openCount > 1

  const dayOn = (day: string) => t('leaveBoard.ask.dayOn', { weekday: weekdayName(weekdayOf(day), i18n.language), date: format(day, 'monthDay') })
  const when = () => {
    const { open: at, closed: shut } = counted!
    const staffDay = (day: string) => closed.data?.find((c) => c.day === day)?.staffDay
    if (shut.length === 1) {
      const { day, name } = shut[0]!
      if (!name) return t('leaveBoard.ask.closedDay', { day: dayOn(day) })
      // "a staff learning day"; a name that would need "an" is said as it is.
      if (staffDay(day) && !/^[aeiou]/i.test(name)) return t('leaveBoard.ask.closedStaff', { day: dayOn(day), name: name.charAt(0).toLowerCase() + name.slice(1) })
      return t('leaveBoard.ask.closedNamed', { day: dayOn(day), name })
    }
    if (shut.length > 1) return t('leaveBoard.ask.closedDays', { count: shut.length, n: n(shut.length) })
    if (at.length === 1) return dayOn(at[0]!)
    const [first, last] = [dayOn(at[0]!), dayOn(at.at(-1)!)]
    return at.length === 2 ? t('leaveBoard.ask.two', { first, second: last }) : t('leaveBoard.ask.span', { first, last })
  }
  const help = () => {
    if (!days || problem) return undefined
    if (checking) return t('leaveBoard.ask.checking')
    if (openCount === 0) return undefined
    const line = t('leaveBoard.ask.help', { days: half && openCount === 1 ? t('leaveBoard.ask.half') : t('leaveBoard.ask.schoolDays', { count: openCount, n: n(openCount) }), when: when() })
    return unchecked ? `${line}. ${t('leaveBoard.ask.unchecked')}` : line
  }

  const button = () => {
    if (state === 'failed') return t('leaveBoard.ask.again')
    if (!ready || openCount === 0) return t('leaveBoard.ask.send')
    return half ? t('leaveBoard.ask.sendHalf') : t('leaveBoard.ask.sendDays', { count: openCount, n: n(openCount) })
  }

  const reset = () => {
    setType(undefined)
    setPick(undefined)
    setPicked({ from: '', to: '' })
    setLength('full_day')
    setReason('')
    setTried(false)
  }

  const submit = async () => {
    const waits = !!days && !!problem && problem !== 'missing'
    if (!online || !type || (!ready && !waits)) return
    if (dayError || halfError) return setTried(true)
    const body = askBody({ type, length, open: counted!.open, reason })
    const asked = await send(body, state === 'failed')
    if (!asked) return
    onAsked(asked.leaveId)
    onClose()
    reset()
    toast({
      message: t('leaveBoard.ask.sent', { when: dates(body.startDate, body.endDate), name: principal }),
      onUndo: () =>
        void takeBack(asked.leaveId, t('leaveBoard.ask.undoReason')).then(
          () => {
            onAsked(undefined)
            toast({ message: t('leaveBoard.ask.undone') })
          },
          () => toast({ message: t('leaveBoard.ask.undoFailed', { name: principal }) }),
        ),
    })
  }

  const blocked = !online || !type || (!counted && (!problem || problem === 'missing'))
  const chips = [
    ...(presets.tomorrow ? [{ value: 'tomorrow', label: t('leaveBoard.ask.tomorrow') }] : []),
    ...(presets.end ? [{ value: 'end', label: dates(presets.end.from, presets.end.to) }] : []),
    ...(presets.week ? [{ value: 'week', label: t('leaveBoard.ask.nextWeek') }] : []),
    { value: 'dates', label: <><Calendar aria-hidden="true" />{t('leaveBoard.ask.pick')}</> },
  ]
  const helpText = help()

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('leaveBoard.my.ask')}
      closeLabel={t('leaveBoard.ask.close')}
      closeDisabled={state === 'sending'}
      presentation="auto"
      sheetHeight="auto"
      footer={
        <>
          {state === 'failed' && online ? (
            <FootError what={t('leaveBoard.ask.failed')} rest={t('leaveBoard.ask.failedRest', { name: principal })} />
          ) : (
            <p className="ef-foot-sum">
              {type && days ? <Trans t={t} i18nKey="leaveBoard.ask.goesTo" values={{ name: principal }} components={{ b: <b /> }} /> : t('leaveBoard.ask.pickFirst')}
              {!online && <> <b role="status">{t('leaveBoard.ask.offline')}</b></>}
            </p>
          )}
          <button type="button" className="ef-btn filled w-full" aria-disabled={blocked || undefined} aria-busy={state === 'sending' || undefined} onClick={() => void submit()}>
            {button()}
          </button>
        </>
      }
    >
      <div className={FIELD}>
        <span id={`${ids}-type`} className="ef-fld-label">{t('leaveBoard.ask.which')}</span>
        <ChoiceChips aria-labelledby={`${ids}-type`} value={type} onChange={(v) => setType(v as LeaveType)} options={ASK_TYPES.map((v) => ({ value: v, label: t(leaveTypeKey(v, archetype)) }))} />
      </div>
      <div className={FIELD}>
        <span id={`${ids}-days`} className="ef-fld-label">{t('leaveBoard.ask.days')}</span>
        <ChoiceChips aria-labelledby={`${ids}-days`} value={pick} onChange={(v) => { setPick(v as Pick); setTried(false) }} options={chips} />
        {pick === 'dates' && (
          <div className="mt-2 grid grid-cols-[repeat(2,minmax(0,200px))] gap-3">
            <DayField label={t('leaveBoard.ask.from')} value={picked.from} min={today} invalid={tried && (dayError === 'past' || dayError === 'closed')} onChange={(from) => setPicked(({ to }) => ({ from, to: to < from ? from : to }))} />
            <DayField label={t('leaveBoard.ask.to')} value={picked.to} min={picked.from || today} invalid={tried && !!dayError && dayError !== 'past'} onChange={(to) => setPicked(({ from }) => ({ from, to }))} />
          </div>
        )}
        {tried && dayError ? <Problem>{t(`leaveBoard.ask.error.${dayError}`)}</Problem> : helpText && <span className="ef-fhelp m-0" aria-live="polite">{helpText}</span>}
      </div>
      <div className={FIELD}>
        <span className="ef-fld-label" aria-hidden="true">{t('leaveBoard.ask.how')}</span>
        <Segmented aria-label={t('leaveBoard.ask.how')} className="flex w-full [&>button]:flex-1" value={length} onChange={setLength} options={LENGTHS.map(([value, word]) => ({ value, label: t(`leaveBoard.ask.${word}`) }))} />
        {tried && halfError && <Problem>{t('leaveBoard.ask.error.half')}</Problem>}
      </div>
      <Field label={t('leaveBoard.ask.why')} optionalText={t('leaveBoard.ask.whyOptional')}>
        <PlainTextarea
          rows={1}
          maxLength={500}
          value={reason}
          placeholder={t('leaveBoard.ask.whyPlaceholder')}
          onChange={(e) => setReason(e.target.value)}
          data-clarity-mask="true"
          className="block field-sizing-content min-h-10 w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3 py-2 text-sm leading-5.5 text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-tertiary))] focus:border-transparent focus:outline-2 focus:outline-solid focus:outline-[rgb(var(--tint))] touch:min-h-11 phone:min-h-16.5 touch:py-2.5 touch:text-base touch:leading-5.5"
        />
      </Field>
    </Drawer>
  )
}
