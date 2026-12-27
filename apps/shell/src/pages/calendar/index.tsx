/**
 * `/calendar` (#717 CA-01–CA-06, CA-10): the school calendar, read only, on
 * today's data (CalendarSource v1).
 *
 * Width decides the layout (§10.4): ≥ 1024 `CalendarShell` with the mini
 * month and the Calendars list in the sidebar; 768–1023 the sidebar behind a
 * toolbar button and the compact Week (N12); < 768 a pushed screen with the
 * tab bar, Schedule | Day | Month, Year from the month title, and the
 * Calendars sheet (N7). Views: Day, Week, Month, Year, Schedule; each its own
 * chunk. Everything the person chose lives in the URL (`school`, `view`,
 * `date`, `layers`, `event`), so Back and a resize keep it; layer choices are
 * also kept per person and school. Keyboard: `useCalendarKeyboard` (§4.4),
 * changes announced in a live region, focus moved to the view on a keyed
 * view change.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Layers } from 'lucide-react'
import {
  CalendarShell,
  CalendarSystemProvider,
  CalendarToolbar,
  EmptyState,
  IconButton,
  KeyboardHelp,
  LayerList,
  MiniMonth,
  MobilePageFrame,
  SegmentedControl,
  Sheet,
  useBreakpoint,
  useCalendarKeyboard,
  type CalendarEvent,
  type CalendarLayer,
} from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { academicYearLabel, addIsoDays, bsOf, bsToAD, useSchoolToday, weekDays, type CalendarCell } from '@edforge/date-utils'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { canOpenSchool, isPortalOnly } from '../../lib/calendar/access'
import { rolesAt } from '../../lib/shell-people'
import {
  LAYER_GROUP,
  LAYER_ROLE,
  permittedLayers,
  readStoredLayers,
  visibleLayers,
  writeStoredLayers,
} from '../../lib/calendar/layers'
import { formatBsDay, formatLayers, parseBsDay, parseLayers, type CalendarPageView, type CalendarSearch, type LayerId } from '../../lib/calendar/search'
import { CALENDAR_LENSES, defaultLensFor, lensLayers, type CalendarLens } from '../../lib/calendar/lens'
import { defaultViewFor } from '../../lib/calendar/presets'
import { termFor, termsIn, type LayeredEvent } from '../../lib/calendar/source'
import { createV1Source } from '../../lib/calendar/v1'
import { currentAcademicYearKey, type getCurrentAcademicYear } from '../../services/home.service'
import { shiftMonth, useCalendarMonths, useCalendarYear, useYearLedger, type BsMonth } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'
import { SubscribeDialog } from '../../components/calendar/SubscribeDialog'
import { dayMarks } from './marks'
import { useDayEvents } from './useDayEvents'
import { ledgerCovers, schoolDaysIn, schoolDaysInRange } from './status'
import { DayClasses } from './DayClasses'

const MonthPane = lazy(() => import('./MonthPane'))
const SchedulePane = lazy(() => import('./SchedulePane'))
const AgendaPane = lazy(() => import('./AgendaPane'))
const YearPane = lazy(() => import('./YearPane'))

const SCHEDULE_MONTHS = 3
const pad = (n: number) => String(n).padStart(2, '0')

function adOf(bs: { year: number; month: number; day: number }): string {
  const d = bsToAD(bs)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The address keeps its day in Bikram Sambat (lib/calendar/search.ts), whatever the school counts in. */
function addressDay(iso: string): string | undefined {
  const bs = bsOf(iso)
  return bs ? formatBsDay(bs) : undefined
}

type CurrentYear = Awaited<ReturnType<typeof getCurrentAcademicYear>>

/** The school year the focused day falls in, when its dates are known. */
function schoolYearAround(year: CurrentYear | undefined, iso: string) {
  if (!year?.startDate || !year.endDate) return null
  const start = year.startDate.slice(0, 10)
  const end = year.endDate.slice(0, 10)
  return start <= iso && iso <= end ? { name: year.name, startDate: start, endDate: end } : null
}

function EventSheet({ event, onClose }: { event: LayeredEvent | null; onClose: () => void }) {
  const text = usePageText()
  const { t } = useTranslation('calendar')
  return (
    <Sheet open={!!event} onClose={onClose} title={event?.title} closeLabel={t('event.close')}>
      {event && (
        <dl className="m-0 flex flex-col gap-3 pb-2 text-base">
          <div>
            <dt className="text-sm text-[rgb(var(--text-secondary))]">{t('event.what')}</dt>
            <dd className="m-0 text-[rgb(var(--text-primary))]">{t(`roles.${event.role}`)}</dd>
          </div>
          <div>
            <dt className="text-sm text-[rgb(var(--text-secondary))]">{t('event.when')}</dt>
            <dd className="m-0 text-[rgb(var(--text-primary))]">{text.span(event.start, event.end)}</dd>
          </div>
        </dl>
      )}
    </Sheet>
  )
}

export default function CalendarPage() {
  const search = useSearch({ strict: false }) as CalendarSearch
  const navigate = useNavigate()
  const text = usePageText()
  const { t } = useTranslation('calendar')
  const { t: tNav } = useTranslation('nav')
  const breakpoint = useBreakpoint()
  const isPhone = breakpoint === 'phone'
  const today = useSchoolToday()
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const check = usePermissionCheck()
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [subscribeOpen, setSubscribeOpen] = useState(false)
  const [help, setHelp] = useState({ open: false, peek: false })
  const [live, setLive] = useState('')
  const viewRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const pending = useRef<'view' | 'search' | null>(null)

  const schoolId = search.school && canOpenSchool(user, search.school) ? search.school : activeSchoolId
  const portalOnly = isPortalOnly(user, schoolId)
  const roles = user && schoolId ? rolesAt(user, schoolId) : []
  // The defaults are chosen once, so a resize keeps the view on screen (§10.4).
  const defaultView = useRef<CalendarPageView>(defaultViewFor({ phone: isPhone, roles, portalOnly }))
  const defaultLens = useRef<CalendarLens>(defaultLensFor({ roles, portalOnly }))
  const view: CalendarPageView = search.view ?? defaultView.current
  const lens: CalendarLens = search.lens ?? defaultLens.current
  const cal = text.months
  const addressed = parseBsDay(search.date)
  const selectedAd = addressed ? adOf(addressed) : today
  // The chosen day as the school counts it: its month is the one on screen.
  const date = cal.of(selectedAd)!
  const month: BsMonth = { year: date.year, month: date.month }
  const week = useMemo(() => weekDays(selectedAd), [selectedAd])
  const weekFirst = cal.of(week[0])
  const weekLast = cal.of(week[6])

  const permitted = useMemo(
    () => (schoolId ? permittedLayers((action, resource) => check({ action, resource, schoolId }), isPortalOnly(user, schoolId)) : []),
    [check, schoolId, user],
  )
  const stored = useMemo(() => (user && schoolId ? readStoredLayers(user.id, schoolId) : null), [user, schoolId])
  const inLens = useMemo(() => lensLayers(lens, permitted), [lens, permitted])
  const shown = useMemo(() => visibleLayers(parseLayers(search.layers), stored, inLens), [search.layers, stored, inLens])

  const queryClient = useQueryClient()
  const source = useMemo(() => createV1Source(text.words, text.lang, queryClient), [text, queryClient])
  const weekKey = `${weekFirst?.year}-${weekFirst?.month}|${weekLast?.year}-${weekLast?.month}`
  const months = useMemo(
    () => {
      if (view === 'year') return []
      if (view === 'schedule') return Array.from({ length: SCHEDULE_MONTHS }, (_, i) => shiftMonth(month, i))
      if (view === 'week' && weekFirst && weekLast) {
        const a = { year: weekFirst.year, month: weekFirst.month }
        return a.year === weekLast.year && a.month === weekLast.month ? [a] : [a, { year: weekLast.year, month: weekLast.month }]
      }
      return [month]
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the months' numbers are their identity
    [view, month.year, month.month, weekKey, cal],
  )
  // Only a step by a month reaches the months either side: Day and Week read a new month when they get there, and a
  // phone's Term view has no previous/next control.
  const prefetchNeighbours = view === 'month' || (view === 'schedule' && !isPhone)
  const calendar = useCalendarMonths(source, schoolId, months, shown, text.words, { prefetchNeighbours, rangeOf: cal.range })
  const currentYear = useQuery<CurrentYear>({ queryKey: currentAcademicYearKey(schoolId ?? ''), enabled: false }).data
  const yearRead = useCalendarYear(source, schoolId, view === 'year' ? date.year : null, shown, text.words, cal.range)
  const yearLedger = useYearLedger(source, schoolId, date.year, view === 'day' && shown.includes('closures'), cal.range)
  const listStart = calendar.data[0]?.range.start
  const listEnd = calendar.data.at(-1)?.range.end
  const eventRange =
    view === 'week'
      ? { start: week[0], end: week[6] }
      : view === 'day'
        ? { start: selectedAd, end: selectedAd }
        : view === 'month'
          ? (calendar.data[0]?.range ?? null)
          : view === 'schedule' && listStart && listEnd
            ? { start: listStart, end: listEnd }
            : null
  const dayEvents = useDayEvents(schoolId, eventRange)
  // One list for every view: the hours' events join the first range read, which each view reads.
  const ranges = useMemo(() => {
    const own = dayEvents.events.filter((e) => shown.includes(e.layer))
    return own.length === 0 ? calendar.data : calendar.data.map((d, i) => (i === 0 ? { ...d, events: [...d.events, ...own] } : d))
  }, [calendar.data, dayEvents.events, shown])
  const first = view === 'year' ? yearRead.data : ranges[0]
  const daysOff = first?.schoolWeek ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !first.schoolWeek!.includes(d)) : [0, 6]
  const span = view === 'week' ? { start: week[0], end: week[6] } : view === 'day' ? { start: selectedAd, end: selectedAd } : first?.range
  const term = first && span ? termFor(first.terms, view === 'schedule' ? today : span.start, span) : undefined
  // Month names the terms that cover the month shown (two across a term change, none outside the terms).
  const termName = view === 'month' ? (first && span ? text.list(termsIn(first.terms, span).map((x) => x.name)) || undefined : undefined) : term?.name
  const loading = calendar.isLoading || yearRead.isLoading || dayEvents.isLoading
  const failed = calendar.isError || yearRead.isError || dayEvents.isError

  const go = (patch: Partial<CalendarSearch>, replace = false) =>
    void navigate({ to: '/calendar', search: { ...search, ...patch }, replace })
  const goDay = (iso: string) => {
    const address = addressDay(iso)
    if (address) go({ date: address })
  }
  const goMonth = (next: BsMonth) =>
    goDay(cal.iso({ ...next, day: Math.min(date.day, cal.days(next.year, next.month)) }))
  const step = (by: 1 | -1) => {
    if (view === 'day') return goDay(addIsoDays(selectedAd, by))
    if (view === 'week') return goDay(addIsoDays(selectedAd, 7 * by))
    if (view === 'year') {
      const year = date.year + by
      if (!cal.range(year, date.month)) return
      return goDay(cal.iso({ year, month: date.month, day: Math.min(date.day, cal.days(year, date.month)) }))
    }
    goMonth(shiftMonth(month, by))
  }
  const selectEvent = (event: CalendarEvent) => go({ event: event.id })
  const toggleLayer = (id: string, on: boolean) => {
    const base = parseLayers(search.layers) ?? stored ?? permitted
    const nextInLens = on ? [...shown, id as LayerId] : shown.filter((l) => l !== id)
    // A layer outside the lens keeps the choice it had, so switching back restores it.
    const next = permitted.filter((p) => (inLens.includes(p) ? nextInLens.includes(p) : base.includes(p)))
    if (user && schoolId) writeStoredLayers(user.id, schoolId, next)
    go({ layers: formatLayers(next) }, true)
  }
  const chooseLens = (next: CalendarLens) => {
    const base = parseLayers(search.layers) ?? stored ?? permitted
    const offered = lensLayers(next, permitted)
    const hasAny = offered.some((id) => base.includes(id))
    const chosen = hasAny ? base : [...base, ...offered]
    if (!hasAny && user && schoolId) writeStoredLayers(user.id, schoolId, chosen)
    go({ lens: next, layers: formatLayers(chosen) })
  }
  const loaded = view === 'year' ? (yearRead.data?.events ?? []) : ranges.flatMap((d) => d.events)
  const openEvent = search.event ? (loaded.find((e) => e.id === search.event) ?? null) : null

  const layers: CalendarLayer[] = inLens.map((id) => ({
    id,
    label: t(`layers.${id}`),
    role: LAYER_ROLE[id],
    on: shown.includes(id),
    group: LAYER_GROUP[id],
  }))
  // The week and the term count their own school days from the ledger, never the month's figure.
  const weekLedger = useMemo(
    () => (view === 'week' ? Object.assign({}, ...calendar.data.map((d) => d.days)) : undefined),
    [view, calendar.data],
  )
  const scheduleLedger = useMemo(
    () => (view === 'schedule' ? Object.assign({}, ...calendar.data.map((d) => d.days)) : undefined),
    [view, calendar.data],
  )
  const weekSchoolDays = view === 'week' ? schoolDaysIn(week, weekLedger) : undefined
  // The term's figure comes from the months the list already loaded: shown only when they
  // cover the whole term, never guessed from part of it (and no extra read on this route).
  const termSchoolDays =
    view === 'schedule' && term && ledgerCovers(term.start, term.end, scheduleLedger)
      ? schoolDaysInRange(term.start, term.end, scheduleLedger)
      : undefined
  const periodSchoolDays =
    view === 'month' ? first?.schoolDays : view === 'week' ? weekSchoolDays : view === 'schedule' ? termSchoolDays : undefined
  const schoolDaysText = periodSchoolDays != null ? t('schoolDays', { count: periodSchoolDays, n: text.n(periodSchoolDays) }) : null
  const subtitle = [termName, schoolDaysText].filter(Boolean).join(' · ')
  const lensControl = inLens.length > 0 && (
    <div className="px-4 py-2">
      <SegmentedControl
        aria-label={t('lens.label')}
        className="w-full [&>button]:flex-1"
        tabs={CALENDAR_LENSES.map((id) => ({ id, label: t(`lens.${id}`) }))}
        value={lens}
        onChange={(v) => chooseLens(v as CalendarLens)}
      />
    </div>
  )

  const yearRange = cal.range(date.year)
  const schoolYear = schoolYearAround(currentYear, selectedAd)
  // A Gregorian school's year grid runs January to December, so only its number heads it, not the school year's name.
  const schoolYearName = schoolYear && text.nepali ? academicYearLabel(schoolYear, cal.system) || schoolYear.name : ''
  const yearSpan = !text.nepali
    ? undefined
    : schoolYear
      ? text.weekTitle(schoolYear.startDate, schoolYear.endDate)
      : yearRange
        ? text.adSpan(yearRange.start, yearRange.end)
        : ''
  const heading =
    view === 'week'
      ? text.weekTitle(week[0], week[6])
      : view === 'day'
        ? text.day(selectedAd)
        : view === 'year'
          ? text.nepali
            ? t('year.viewTitle', { year: text.n(schoolYearName || date.year) })
            : text.n(date.year)
          : view === 'schedule'
            ? (term?.name ?? t('views.schedule'))
            : text.monthYear(month.year, month.month)
  const headingLine =
    view === 'week'
      ? [text.adSpan(week[0], week[6]), termName, schoolDaysText].filter(Boolean).join(' · ')
      : view === 'day'
        ? [text.weekday(selectedAd, 'long'), text.adDay(selectedAd, true), termName].filter(Boolean).join(' · ')
        : view === 'year' && yearRange
          ? yearSpan
          : view === 'schedule'
            ? [
                term
                  ? text.rangeLine(term.start, term.end)
                  : first?.range
                    ? text.rangeLine(first.range.start, first.range.end)
                    : null,
                schoolDaysText,
              ]
                .filter(Boolean)
                .join(' · ')
            : undefined
  const announcement = t('announce', { view: t(`views.${view}`), title: heading })
  const announced = useRef(announcement)
  useEffect(() => {
    if (announced.current === announcement) return
    announced.current = announcement
    setLive(announcement)
  }, [announcement])
  useEffect(() => {
    if (pending.current === 'view') viewRef.current?.focus()
    if (pending.current === 'search') {
      const field = viewRef.current?.querySelector<HTMLInputElement>('input[type="search"]')
      if (!field) return
      field.focus()
    }
    pending.current = null
  })

  useCalendarKeyboard({
    onToday: () => go({ date: addressDay(today) }),
    onView: (v) => {
      if (v === view) return
      pending.current = 'view'
      go({ view: v })
    },
    onNext: () => step(1),
    onPrevious: () => step(-1),
    onSearch: () => {
      const field = searchRef.current ?? viewRef.current?.querySelector<HTMLInputElement>('input[type="search"]')
      if (field) return field.focus()
      // The phone's search field lives in Schedule: show it, then focus it.
      pending.current = 'search'
      go({ view: 'schedule' })
    },
    onHelp: () => setHelp({ open: true, peek: false }),
    onEscape: () => {
      if (help.open) setHelp({ open: false, peek: false })
      else if (search.event) go({ event: undefined }, true)
    },
    onPeek: (showing) => setHelp((h) => (showing ? (h.open ? h : { open: true, peek: true }) : h.peek ? { open: false, peek: false } : h)),
  })

  // Subscribe (R4B-9): the feeds are read only when the dialog opens.
  const subscribeButton = schoolId && inLens.length > 0 && (
    <button
      type="button"
      onClick={() => setSubscribeOpen(true)}
      className="mt-3 inline-flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-semibold text-[rgb(var(--tint))] hover:bg-[rgb(var(--background-tertiary))]"
    >
      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
      {t('subscribe.button')}
    </button>
  )
  const subscribeDialog = subscribeOpen && schoolId && <SubscribeDialog schoolId={schoolId} formatDay={(iso) => text.day(iso)} onClose={() => setSubscribeOpen(false)} />
  // A layer the server could not read (R4B-9) is named, never drawn as empty.
  const unavailable = [...new Set((view === 'year' ? [yearRead.data] : calendar.data).flatMap((d) => d?.unavailable ?? []))]
  const unavailableNote = !failed && unavailable.length > 0 && (
    <p role="status" className="mx-4 my-2 rounded-xl bg-[rgb(var(--state-warning-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
      {t('unavailable', { layers: text.list(unavailable.map((id) => t(`layers.${id}`))) })}
    </p>
  )
  const errorBanner = failed && (
    <div role="alert" className="mx-4 my-2 flex flex-wrap items-center justify-between gap-x-3 rounded-xl bg-[rgb(var(--state-danger-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
      <span>{t('error.title')}</span>
      <button
        type="button"
        onClick={() => {
          calendar.retry()
          yearRead.retry()
          dayEvents.retry()
        }}
        className="min-h-11 rounded-lg px-2 font-semibold">
        {t('error.retry')}
      </button>
    </div>
  )

  const pane = !schoolId ? (
    <EmptyState title={t('noSchool')} />
  ) : inLens.length === 0 ? (
    <EmptyState title={t('noLayers')} />
  ) : (
    <Suspense fallback={<div aria-busy="true" className="min-h-40" />}>
      {view === 'month' ? (
        <MonthPane
          month={month}
          data={ranges[0]}
          today={today}
          selected={selectedAd}
          daysOff={daysOff}
          phone={isPhone}
          loading={loading}
          onSelectDay={goDay}
          onSelectEvent={selectEvent}
          onMonthChange={goMonth}
          onOpenYear={isPhone ? () => go({ view: 'year' }) : undefined}
        />
      ) : view === 'week' || view === 'day' ? (
        <AgendaPane
          mode={view}
          day={selectedAd}
          week={week}
          months={ranges}
          yearDays={yearLedger?.days}
          today={today}
          daysOff={daysOff}
          compact={breakpoint !== 'desktop'}
          onSelectDay={goDay}
          onSelectEvent={selectEvent}
          classes={view === 'day' && schoolId && !portalOnly ? <DayClasses schoolId={schoolId} day={selectedAd} /> : undefined}
        />
      ) : view === 'year' ? (
        <YearPane
          year={date.year}
          data={yearRead.data}
          today={today}
          loading={loading}
          onSelectMonth={(m) => go({ view: 'month', date: addressDay(cal.iso({ year: date.year, month: m, day: Math.min(date.day, cal.days(date.year, m)) })) })}
        />
      ) : (
        <SchedulePane
          months={ranges}
          today={today}
          query={query}
          onQuery={setQuery}
          phone={isPhone}
          loading={loading}
          onSelectEvent={selectEvent}
        />
      )}
    </Suspense>
  )

  const viewBox = (
    <div ref={viewRef} tabIndex={-1} aria-label={heading} data-calendar-view={view} className="outline-none">
      {pane}
    </div>
  )
  const overlays = (
    <>
      <div aria-live="polite" data-calendar-live="" className="sr-only">
        {live}
      </div>
      <KeyboardHelp open={help.open} peek={help.peek} onClose={() => setHelp({ open: false, peek: false })} />
    </>
  )

  const eventSheet = <EventSheet event={openEvent} onClose={() => go({ event: undefined }, true)} />

  if (isPhone) {
    return (
      <CalendarSystemProvider value={cal.system}>
        <MobilePageFrame
          chrome="pushed"
          title={t('title')}
          subtitle={subtitle || undefined}
          back={{ label: tNav('phoneTabs.today'), href: '/home', onPress: () => void navigate({ to: '/home' }) }}
          trailing={
            inLens.length > 0 ? (
              <IconButton icon={Layers} label={t('layers.title')} variant="ghost" size="icon" onClick={() => setSheetOpen(true)} />
            ) : undefined
          }
          accessory={
            <SegmentedControl
              aria-label={t('views.label')}
              className="w-full [&>button]:flex-1"
              tabs={[
                { id: 'schedule', label: t('views.schedule') },
                { id: 'day', label: t('views.day') },
                { id: 'week', label: t('views.week') },
                { id: 'month', label: t('views.month') },
              ]}
              value={view}
              onChange={(v) => go({ view: v as CalendarPageView })}
            />
          }
        >
          {errorBanner}
          {unavailableNote}
          {viewBox}
          {overlays}
          <Sheet
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            title={t('layers.title')}
            showCloseButton={false}
            headerActions={
              <button type="button" onClick={() => setSheetOpen(false)} className="min-h-11 rounded-lg px-2 text-base font-semibold text-[rgb(var(--tint))]">
                {t('layers.done')}
              </button>
            }
          >
            {lensControl}
            <LayerList variant="sheet" layers={layers} onToggle={toggleLayer} />
            {subscribeButton}
          </Sheet>
          {subscribeDialog}
          {eventSheet}
        </MobilePageFrame>
      </CalendarSystemProvider>
    )
  }

  const searchField = (
    <Input
      ref={searchRef}
      type="search"
      value={query}
      aria-label={t('search.label')}
      placeholder={t('search.placeholder')}
      onChange={(e) => {
        setQuery(e.target.value)
        if (view !== 'schedule' && e.target.value.trim()) go({ view: 'schedule' })
      }}
      className="w-56 bg-[rgb(var(--background-tertiary))]"
    />
  )

  return (
    <CalendarSystemProvider value={cal.system}>
      <div className="flex min-h-[calc(100dvh-var(--shell-topbar-h,3.5rem))] flex-col">
        <CalendarShell
          className="flex-1"
          phoneView="schedule"
          onPhoneViewChange={() => undefined}
          sidebar={
            <>
              <MiniMonth
                year={month.year}
                month={month.month}
                today={today}
                selected={selectedAd}
                daysOff={daysOff}
                marks={first ? dayMarks(first.events) : undefined}
                onSelect={(day: string, _cell: CalendarCell) => goDay(day)}
                onMonthChange={goMonth}
              />
              {lensControl}
              {inLens.length > 0 && <LayerList layers={layers} onToggle={toggleLayer} />}
              {subscribeButton}
            </>
          }
          toolbar={
            <CalendarToolbar
              month={view === 'month' ? month : undefined}
              title={view === 'month' ? undefined : heading}
              subtitle={headingLine}
              term={termName}
              schoolDays={view === 'month' ? (first?.schoolDays ?? undefined) : undefined}
              onToday={() => go({ date: addressDay(today) })}
              onPrevious={() => step(-1)}
              onNext={() => step(1)}
              view={view}
              views={['day', 'week', 'month', 'schedule', 'year']}
              onViewChange={(v) => go({ view: v as CalendarPageView })}
              search={searchField}
            />
          }
        >
          {errorBanner}
          {unavailableNote}
          {viewBox}
        </CalendarShell>
        {overlays}
        {subscribeDialog}
        {eventSheet}
      </div>
    </CalendarSystemProvider>
  )
}
