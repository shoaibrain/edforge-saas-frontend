/**
 * Record leave for someone who phoned in: who, which leave, which days, how much
 * of the day and why, in a panel over the Leave page (a sheet on a phone). The
 * line over the button says what will happen, and the button names it. It is
 * recorded and approved in one go, so it counts as away at once.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Calendar } from 'lucide-react'
import type { LeaveType } from '@aibrains/shared-types'
import { Trans, useTranslation } from '@edforge/i18n'
import { useSchoolDate, weekdayName } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { DecidePanel, useHigToast, useOnlineStatus } from '@edforge/ui'
import { ChoiceChips } from '@edforge/ui/forms'
import { useSchoolClosures, useSchoolDays } from '../../hooks/usePeopleData'
import { useRecordLeave } from '../../hooks/useRecordLeave'
import { addDays, askBody, askedDays, daysBetween, daysProblem, jobKey, leaveTypeKey, recordPresets, weekdayOf, type Days, type LeaveLength, type PersonRow } from '../../lib/people'
import { DayField, FIELD, HowMuch, Problem, Why } from './fields'
import { PanelFoot } from './PanelFoot'
import { WhoField } from './WhoField'
import { useLeaveWords } from './leave-words'

type Pick = 'today' | 'tomorrow' | 'week' | 'dates'
/** The four the panel offers, in its order. */
const TYPES: readonly LeaveType[] = ['sick', 'personal', 'annual', 'unpaid']

export function RecordLeave({ schoolId, people, loading, defaultStaffId, defaultDay, onClose }: {
  schoolId: string
  people: readonly PersonRow[]
  loading: boolean
  /** Who the leave is for, when opened from their profile. */
  defaultStaffId?: string
  defaultDay?: string
  onClose: () => void
}) {
  const { t, i18n } = useTranslation('people')
  const { today, format } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const online = useOnlineStatus()
  const toast = useHigToast()
  const { n, dates } = useLeaveWords()
  const schoolDays = useSchoolDays(schoolId)
  const { state, record, takeBack } = useRecordLeave({ approval: t('leaveBoard.record.note'), undo: t('leaveBoard.record.undoReason') })
  const ids = useId()

  const presets = useMemo(() => recordPresets(today, schoolDays), [today, schoolDays])
  const opens = defaultDay ?? today
  const [staffId, setStaffId] = useState(defaultStaffId)
  const [type, setType] = useState<LeaveType>('sick')
  const [choice, setChoice] = useState<Pick>()
  const [picked, setPicked] = useState<Days>({ from: opens, to: opens })
  const [length, setLength] = useState<LeaveLength>('full_day')
  const [reason, setReason] = useState('')

  const staff = useMemo(() => people.filter((p) => p.onStaff && p.today.kind !== 'suspended'), [people])
  const person = staff.find((p) => p.id === staffId)
  // The week only settles once the school's days are read, so the first choice is worked out, not kept.
  const pick = choice && (choice === 'dates' || presets[choice]) ? choice : opens === today && presets.today ? 'today' : 'dates'
  const days = pick === 'dates' ? picked : presets[pick]!
  const problem = daysProblem(days, today, true)
  const span = pick === 'dates' && !problem ? picked : { from: today, to: addDays(today, 6) }
  const closed = useSchoolClosures(schoolId, span.from, span.to, !!person)
  const checking = closed.isPending && closed.fetchStatus !== 'paused'
  const closures = useMemo(() => new Map((closed.data ?? []).map((c) => [c.day, c.name])), [closed.data])
  const shut = (day: string) => !schoolDays.includes(weekdayOf(day)) || closures.has(day)

  const open = problem || checking ? [] : askedDays(days, schoolDays, closures).open
  const startsShut = !problem && !checking && shut(days.from)
  const half = length !== 'full_day'
  const tooLong = half && open.length > 1
  const ready = !!person && open.length > 0 && !startsShut && !tooLong

  const whoRef = useRef<HTMLInputElement>(null)
  const typeRef = useRef<HTMLDivElement>(null)
  // The field that held the focus goes away once someone is picked, or let go.
  const move = useRef(!person)
  useEffect(() => {
    if (!move.current) return
    move.current = false
    if (person) typeRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    else whoRef.current?.focus()
  }, [person])
  const pickWho = (next: string | undefined) => {
    move.current = true
    setStaffId(next)
  }

  const does = (p: PersonRow) => p.staff.title?.split('·').at(-1)?.trim() || t(jobKey(p.staff.role), { defaultValue: p.staff.role })
  const dayOn = (day: string) => t('leaveBoard.ask.dayOn', { weekday: weekdayName(weekdayOf(day), i18n.language), date: format(day, 'monthDay') })

  const help = () => {
    if (checking) return t('leaveBoard.ask.checking')
    const line =
      open.length === 1
        ? `${weekdayName(weekdayOf(open[0]!), i18n.language)}, ${format(open[0]!, 'medium')}`
        : t('leaveBoard.record.days', { days: t('leaveBoard.ask.span', { first: dayOn(open[0]!), last: dayOn(open.at(-1)!) }), count: open.length, n: n(open.length) })
    return closed.data ? line : `${line}. ${t('leaveBoard.ask.unchecked')}`
  }

  const kind = type === 'sick' ? t('leaveBoard.record.sick') : t('leaveBoard.record.kind', { type: t(leaveTypeKey(type, archetype)).toLowerCase() })
  /** "today", "this afternoon", "tomorrow morning", "on Friday, Feb 12". */
  const when = (day: string) => {
    const part = length === 'half_day_am' ? 'Morning' : length === 'half_day_pm' ? 'Afternoon' : ''
    if (day === today) return t(`leaveBoard.record.when.today${part}`)
    if (day === addDays(today, 1)) return t(`leaveBoard.record.when.tomorrow${part}`)
    return t(`leaveBoard.record.when.day${part}`, { day: dayOn(day) })
  }
  /** "Wed to Fri", and past a week the dates. */
  const away = (from: string, to: string) => {
    if (daysBetween(from, to).length > 7) return dates(from, to)
    const [first, last] = [from, to].map((day) => weekdayName(weekdayOf(day), i18n.language, 'short'))
    return t('leaveBoard.ask.span', { first, last })
  }

  const sum = () => {
    if (!person) return t('leaveBoard.record.pickWho')
    if (tooLong) return t('leaveBoard.record.pickOne')
    if (checking) return t('leaveBoard.ask.checking')
    if (!ready) return t('leaveBoard.record.pickDay')
    const [from, to] = [open[0]!, open.at(-1)!]
    const values = { name: person.name, kind, ...(open.length === 1 ? { when: when(from) } : { n: n(open.length), when: away(from, to) }) }
    return <Trans t={t} i18nKey={open.length === 1 ? 'leaveBoard.record.sum' : 'leaveBoard.record.sumDays'} values={values} components={{ b: <b /> }} />
  }

  const button = () => {
    if (state === 'failed' || state === 'waiting') return t('leaveBoard.ask.again')
    if (!ready) return t('leaveBoard.record.open')
    return half ? t('leaveBoard.record.saveHalf') : t('leaveBoard.record.save', { count: open.length, n: n(open.length) })
  }

  const save = async () => {
    if (!ready || !online) return
    const body = askBody({ type, length, open, reason })
    const { id, name } = person
    const done = await record(id, body)
    if (!done) return
    onClose()
    const said =
      body.endDate < today ? t('leaveBoard.record.donePast', { name })
      : open.length === 1 ? t('leaveBoard.record.done', { name, when: when(open[0]!) })
      : t('leaveBoard.record.doneDays', { name, when: dates(body.startDate, body.endDate) })
    toast({
      message: said,
      onUndo: () =>
        void takeBack(id, done.leaveId).then(
          () => toast({ message: t('leaveBoard.record.undone', { name }) }),
          () => toast({ message: t('leaveBoard.record.undoFailed', { name }) }),
        ),
    })
  }

  const choose = (next: Pick) => {
    // Pick dates opens on the days that were chosen.
    if (next === 'dates' && pick !== 'dates') setPicked(days)
    setChoice(next)
  }
  const chips = [
    ...(presets.today ? [{ value: 'today', label: t('leaveBoard.record.today') }] : []),
    ...(presets.tomorrow ? [{ value: 'tomorrow', label: t('leaveBoard.ask.tomorrow') }] : []),
    ...(presets.week ? [{ value: 'week', label: t('leaveBoard.record.week') }] : []),
    { value: 'dates', label: <><Calendar aria-hidden="true" />{t('leaveBoard.ask.pick')}</> },
  ]
  const blocked = !ready || !online
  const failed =
    state === 'failed' ? { what: t('leaveBoard.record.failed'), rest: t('leaveBoard.record.failedRest') }
    : state === 'waiting' ? { what: t('leaveBoard.record.waiting'), rest: t('leaveBoard.record.waitingRest') }
    : undefined

  return (
    <DecidePanel
      open
      onClose={onClose}
      title={t('leaveBoard.record.title')}
      label={t('leaveBoard.record.title')}
      closeLabel={t('leaveBoard.ask.close')}
      busy={state === 'sending'}
      foot={
        <PanelFoot sum={sum()} failed={failed} offline={online ? undefined : t('leaveBoard.record.offline')}>
          <button type="button" className="ef-btn filled min-h-12 w-full text-base" aria-disabled={blocked || undefined} aria-busy={state === 'sending' || undefined} onClick={() => void save()}>
            {button()}
          </button>
        </PanelFoot>
      }
    >
      <WhoField people={staff} person={person} loading={loading} does={does} onChange={pickWho} inputRef={whoRef} />
      {person && (
        <>
          <div ref={typeRef} className={FIELD}>
            <span id={`${ids}-type`} className="ef-fld-label">{t('leaveBoard.ask.which')}</span>
            <ChoiceChips aria-labelledby={`${ids}-type`} value={type} onChange={(v) => setType(v as LeaveType)} options={TYPES.map((v) => ({ value: v, label: t(leaveTypeKey(v, archetype)) }))} />
          </div>
          <div className={FIELD}>
            <span id={`${ids}-days`} className="ef-fld-label">{t('leaveBoard.ask.days')}</span>
            <ChoiceChips aria-labelledby={`${ids}-days`} value={pick} onChange={(v) => choose(v as Pick)} options={chips} />
            {pick === 'dates' && (
              <div className="mt-2 grid grid-cols-[repeat(2,minmax(0,200px))] gap-3">
                <DayField label={t('leaveBoard.ask.from')} value={picked.from} invalid={startsShut} onChange={(from) => setPicked(({ to }) => ({ from, to: to < from ? from : to }))} />
                <DayField label={t('leaveBoard.ask.to')} value={picked.to} min={picked.from} invalid={problem === 'order' || problem === 'far'} onChange={(to) => setPicked(({ from }) => ({ from, to }))} />
              </div>
            )}
            {problem === 'order' || problem === 'far' ? <Problem>{t(problem === 'far' ? 'leaveBoard.record.far' : 'leaveBoard.ask.error.order')}</Problem>
              : startsShut ? <Problem>{t('leaveBoard.record.closed', { day: dayOn(days.from) })}</Problem>
              : (checking || open.length > 0) && !problem && <span className="ef-fhelp m-0" aria-live="polite">{help()}</span>}
          </div>
          <HowMuch value={length} onChange={setLength} problem={tooLong} />
          <Why tall value={reason} onChange={setReason} seenBy={t('leaveBoard.record.whySeen', { name: person.staff.firstName })} placeholder={t('leaveBoard.record.whyPh')} />
        </>
      )}
    </DecidePanel>
  )
}
