/**
 * New event (shell/calendar/new-event): one sheet on a phone, the side panel
 * wider, with the draft drawn in the day it lands on. Every date, time and
 * choice is the browser's own (ruling 24 Dec 00:26).
 */
import { useId, type ReactNode } from 'react'
import { CalendarOff, CircleAlert, Loader2, TriangleAlert } from 'lucide-react'
import { cn, Drawer, keepTogether, KindMark, KindTile, type CalendarItem, type KindRegistry } from '@edforge/ui'
import { PlainInput, PlainTextarea, Switch } from '@edforge/ui/forms'
import { minutesOf } from '@edforge/date-utils'
import { useCalendarRead, useSchoolBell, type AddKind } from '../../../../components/calendar'
import { clockWords, WEEKDAYS, weekdayOf, type Dates } from '../dates'
import { around, clashOf, DRAFT_ID, endsTooSoon, isNear, isReady, newEventOf, staffOnly, startingAt, whenItFalls, withKind, type Draft } from './draft'
import { ChoiceValue, EditableValue, Group, Row } from './Row'
import type { Adding } from './useAddEvent'
import { ADD_WORDS } from './words'

export interface NewEventSheetProps {
  draft: Draft
  open: boolean
  onDraft: (draft: Draft) => void
  onClose: () => void
  kindsToAdd: readonly AddKind[]
  kinds: KindRegistry
  dates: Dates
  today: string
  online: boolean
  adding: Adding
  /** This school may keep a whole-school event from its families. */
  canHide: boolean
}

const hhmm = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`

function Foot({ id, bad, children }: { id?: string; bad?: boolean; children: ReactNode }) {
  return (
    <p id={id} role={bad ? 'alert' : undefined} className={cn('mx-3.5 mb-0 -mt-1 flex items-start gap-1.5 text-phone-footnote leading-4.5', bad ? 'text-state-danger-fg' : 'text-text-secondary')}>
      {bad && <CircleAlert aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" strokeWidth={1.75} />}
      {children}
    </p>
  )
}

function Warning({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-wrap items-start gap-x-2.5 gap-y-2 rounded-[var(--radius-md)] bg-state-warning-bg px-3.5 py-3 text-sm leading-5 text-state-warning-fg [&>svg]:mt-0.5 [&>svg]:h-4.5 [&>svg]:w-4.5 [&>svg]:flex-none">
      {icon}
      <span className="flex-[1_1_200px] text-text-primary">{children}</span>
      {action}
    </div>
  )
}

function Around({ title, items, kinds, hit }: { title: string; items: readonly CalendarItem[]; kinds: KindRegistry; hit?: string }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-0.5 rounded-[var(--radius-md)] bg-background-primary px-3.5 py-2.5">
      <h3 id={id} className="mb-1 mt-0 text-phone-footnote font-semibold leading-4.5 tracking-normal text-text-secondary">
        {title}
      </h3>
      {items.map((item) => (
        <div
          key={item.id}
          className={cn('-mx-2 grid min-h-8 grid-cols-[22px_72px_1fr] items-center gap-2 rounded-lg px-2 text-sm leading-5', item.id === DRAFT_ID && 'outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-tint', item.id === hit && 'bg-state-warning-bg')}
        >
          <KindMark kind={item.kind} kinds={kinds} />
          <b className="font-medium tabular-nums text-text-secondary">{clockWords(item.startMinute!)}</b>
          <span className={cn(item.id === DRAFT_ID && 'font-semibold')}>{keepTogether(item.title)}</span>
        </div>
      ))}
    </section>
  )
}

export function NewEventSheet({ draft, open, onDraft, onClose, kindsToAdd, kinds, dates, today, online, adding, canHide }: NewEventSheetProps) {
  const at = useId()
  const { bell } = useSchoolBell(draft.date)
  const { read } = useCalendarRead({ from: draft.date, to: draft.date })
  const items = read?.items ?? []

  const change = (part: Partial<Draft>) => {
    adding.clear()
    onDraft({ ...draft, ...part })
  }
  const weekday = WEEKDAYS[weekdayOf(draft.date)]!
  const shown = draft.date === today ? ADD_WORDS.today : weekday
  const day = `${shown}, ${dates.shortDay(draft.date)}`
  const named = isNear(draft.date, today) ? weekday : `${weekday}, ${dates.shortDay(draft.date)}`
  const closes = draft.kind === 'holiday'
  const fee = draft.kind === 'fees'
  const tooSoon = endsTooSoon(draft)
  const clash = clashOf(draft, items)
  const near = around(draft, items, clash)
  const falls = tooSoon || clash ? undefined : whenItFalls(draft, bell)
  const calledFor = items.filter((item) => item.start === draft.date && kinds.layerOf(item.kind) !== 'leave')
  const fixed = staffOnly(draft.kind)
  const audiences = [...(fixed === true ? [] : [{ value: 'all', label: ADD_WORDS.wholeSchool }]), ...(fixed === false ? [] : [{ value: 'staff', label: ADD_WORDS.allStaff }])]
  const familiesSee = !draft.staff && (!canHide || draft.families)
  const ready = isReady(draft)
  const commit = closes ? ADD_WORDS.closeSchool(named) : ADD_WORDS.commit

  const summary = !draft.title.trim() ? ADD_WORDS.needsTitle : tooSoon ? ADD_WORDS.needsEnd : !online ? ADD_WORDS.offline : closes ? undefined : fee ? ADD_WORDS.sumFees : familiesSee ? ADD_WORDS.sumAll : ADD_WORDS.sumStaff
  const label = adding.saving ? ADD_WORDS.adding : adding.failed ? ADD_WORDS.tryAgain : online ? commit : ADD_WORDS.whenOnline

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={ADD_WORDS.title}
      closeLabel={ADD_WORDS.close}
      presentation="auto"
      side="left"
      sheetHeight="auto"
      closeDisabled={adding.saving}
      footer={
        <>
          {adding.failed ? (
            <p role="alert" className="m-0 flex items-start gap-1.5 text-sm leading-5 text-state-danger-fg">
              <CircleAlert aria-hidden="true" className="mt-px h-4.5 w-4.5 flex-none" strokeWidth={1.75} />
              <span>
                <b className="font-semibold">{ADD_WORDS.failed}</b> {adding.failed}
              </span>
            </p>
          ) : (
            summary && <p className="ef-foot-sum">{summary}</p>
          )}
          <button
            type="button"
            aria-disabled={!ready || undefined}
            aria-busy={adding.saving || undefined}
            onClick={() => ready && !adding.saving && void adding.add(newEventOf(draft, canHide), named)}
            className={cn('ef-btn', closes ? 'bg-action-danger-bg text-on-tint' : 'filled')}
          >
            {adding.saving && <Loader2 aria-hidden="true" className="animate-spin" />}
            {label}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-text-primary">
        <PlainInput
          aria-label={ADD_WORDS.eventTitle}
          placeholder={ADD_WORDS.eventTitle}
          value={draft.title}
          maxLength={120}
          data-autofocus
          onChange={(event) => change({ title: event.target.value })}
          className="min-h-12 w-full rounded-[var(--radius-md)] bg-background-primary px-3.5 py-2.5 text-phone-body font-semibold leading-6 text-text-primary placeholder:font-medium placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-tint"
        />
        <Group>
          <Row name={ADD_WORDS.kind} id={`${at}-kind`}>
            <ChoiceValue
              id={`${at}-kind`}
              plain
              icon={<KindTile kind={draft.kind} kinds={kinds} className="h-6.5 w-6.5" />}
              value={draft.kind}
              options={kindsToAdd.map((kind) => ({ value: kind, label: kinds.get(kind)?.word ?? kind }))}
              onPick={(kind) => {
                adding.clear()
                onDraft(withKind(draft, kindsToAdd.find((each) => each === kind)!))
              }}
            />
          </Row>
        </Group>
        <Group>
          <Row name={ADD_WORDS.allDay}>
            <Switch size="lg" aria-label={ADD_WORDS.allDay} checked={draft.allDay} disabled={closes} onChange={(allDay) => change({ allDay })} />
          </Row>
          <Row name={ADD_WORDS.starts} named>
            <EditableValue
              shown={draft.allDay ? day : `${day} · ${clockWords(draft.start)}`}
              fields={[
                { type: 'date', label: ADD_WORDS.day, value: draft.date, min: today, onValue: (date) => date && change({ date }) },
                ...(draft.allDay ? [] : [{ type: 'time' as const, label: ADD_WORDS.time, value: hhmm(draft.start), onValue: (time: string) => time && change(startingAt(draft, minutesOf(time))) }]),
              ]}
            />
          </Row>
          {!draft.allDay && (
            <Row name={ADD_WORDS.ends} named>
              <EditableValue shown={clockWords(draft.end)} invalid={tooSoon ? `${at}-end` : undefined} fields={[{ type: 'time', label: ADD_WORDS.ends, value: hhmm(draft.end), onValue: (time) => time && change({ end: minutesOf(time) }) }]} />
            </Row>
          )}
        </Group>
        {tooSoon ? (
          <Foot id={`${at}-end`} bad>
            {ADD_WORDS.endsTooSoon}
          </Foot>
        ) : (
          falls && <Foot>{falls}</Foot>
        )}
        {clash && (
          <Warning
            icon={<TriangleAlert aria-hidden="true" strokeWidth={1.75} />}
            action={
              clash.free !== undefined && (
                <button type="button" onClick={() => change(startingAt(draft, clash.free!))} className="ef-btn ml-auto min-h-11 bg-tint-soft text-tint-ink">
                  {ADD_WORDS.moveTo(clockWords(clash.free))}
                </button>
              )
            }
          >
            {ADD_WORDS.inUse(draft.where, clash.item.title, clockWords(clash.item.endMinute!))}
          </Warning>
        )}
        {closes && (
          <Warning icon={<CalendarOff aria-hidden="true" strokeWidth={1.75} />}>
            <b className="font-semibold">{ADD_WORDS.noAttendance}</b>
            {calledFor.length > 0 && ` ${ADD_WORDS.alsoThatDay(weekday, calledFor.length, calledFor.slice(0, 2).map((item) => item.title))}`}
          </Warning>
        )}
        {near.length > 0 && <Around title={ADD_WORDS.soFar(shown)} items={near} kinds={kinds} hit={clash?.item.id} />}
        <Group>
          <Row name={ADD_WORDS.audience} id={`${at}-for`}>
            <ChoiceValue id={`${at}-for`} value={draft.staff ? 'staff' : 'all'} options={audiences} onPick={(who) => change({ staff: who === 'staff' })} />
          </Row>
          {!closes && !fee && (
            <Row name={ADD_WORDS.where} named sub={familiesSee && draft.where.trim() ? ADD_WORDS.seesPlace : undefined}>
              <EditableValue shown={draft.where.trim() || ADD_WORDS.optional} faint={!draft.where.trim()} fields={[{ label: ADD_WORDS.where, value: draft.where, maxLength: 120, onValue: (where) => change({ where }) }]} />
            </Row>
          )}
          {!closes && canHide && (
            <Row name={ADD_WORDS.families}>
              <Switch size="lg" aria-label={ADD_WORDS.families} checked={familiesSee} disabled={draft.staff} onChange={(families) => change({ families })} />
            </Row>
          )}
        </Group>
        <Foot>{closes ? ADD_WORDS.familiesClosed : familiesSee ? ADD_WORDS.familiesOn : ADD_WORDS.familiesOff}</Foot>
        {!closes && (
          <Group>
            <PlainTextarea
              aria-label={ADD_WORDS.notes}
              placeholder={ADD_WORDS.notesHint}
              rows={2}
              value={draft.notes}
              maxLength={1000}
              onChange={(event) => change({ notes: event.target.value })}
              className="min-h-16 w-full px-3.5 py-3 text-base leading-5.5 text-text-primary placeholder:text-text-tertiary"
            />
          </Group>
        )}
      </div>
    </Drawer>
  )
}
