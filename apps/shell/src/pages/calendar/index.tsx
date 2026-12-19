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
  useShellTaskBarShown,
  type CalendarEvent,
  type CalendarLayer,
} from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { academicYearLabel, addIsoDays, bsOf, bsRange, bsToAD, getDaysInBSMonth, periodClockLabel, useSchoolToday, weekDays, type CalendarCell } from '@edforge/date-utils'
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
import { CALENDAR_LENSES, defaultLensFor, lensLayers, lensOptionsFor, lensWord, restrictLayersByRole, type CalendarLens } from '../../lib/calendar/lens'
import { defaultViewFor } from '../../lib/calendar/presets'
import { termFor, termsIn } from '../../lib/calendar/source'
import { createV1Source } from '../../lib/calendar/v1'
import type { DayStatus } from '../../lib/calendar/source'
import { currentAcademicYearKey, type getCurrentAcademicYear } from '../../services/home.service'
import { shiftMonth, useCalendarMonths, useCalendarYear, type BsMonth } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'
import { SubscribeDialog } from '../../components/calendar/SubscribeDialog'
import { CalendarBar } from '../../components/calendar/CalendarBar'
import { DateMenu } from '../../components/calendar/DateMenu'
import { SchoolLine } from '../../components/layout/SchoolSwitcher'
import { QuickLook, type QuickLookData } from '../../components/calendar/QuickLook'
import { useClassPeriods } from '../../hooks/useClassPeriods'
import { useTimetableRange } from '../../hooks/useTimetableRange'
import { chooseBell } from '../../lib/calendar/weekLayout'
import { useNowMinutes } from './useNowMinutes'
import { dayMarks } from './marks'
import { dayStatus, ledgerCovers, schoolDaysInRange } from './status'
import { useSchedulingAccess } from '../../lib/scheduling/access'

const MonthPane = lazy(() => import('./MonthPane'))
const SchedulePane = lazy(() => import('./SchedulePane'))
const DayPane = lazy(() => import('./DayPane'))
const WeekPane = lazy(() => import('./WeekPane'))
const YearPane = lazy(() => import('./YearPane'))

const SCHEDULE_MONTHS = 3
const pad = (n: number) => String(n).padStart(2, '0')

function adOf(bs: { year: number; month: number; day: number }): string {
  const d = bsToAD(bs)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

type CurrentYear = Awaited<ReturnType<typeof getCurrentAcademicYear>>

/** The school year the focused day falls in, when its dates are known. */
function schoolYearAround(year: CurrentYear | undefined, iso: string) {
  if (!year?.startDate || !year.endDate) return null
  const start = year.startDate.slice(0, 10)
  const end = year.endDate.slice(0, 10)
  return start <= iso && iso <= end ? { name: year.name, startDate: start, endDate: end } : null
}

export default function CalendarPage() {
  const search = useSearch({ strict: false }) as CalendarSearch
  const navigate = useNavigate()
  const text = usePageText()
  const { t } = useTranslation('calendar')
  const { t: tNav } = useTranslation('nav')
  const breakpoint = useBreakpoint()
  const isPhone = breakpoint === 'phone'
  const schoolUnderTitle = useShellTaskBarShown()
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
  const roles = useMemo(() => (user && schoolId ? rolesAt(user, schoolId) : []), [user, schoolId])
  // The defaults are chosen once, so a resize keeps the view on screen (§10.4).
  const defaultView = useRef<CalendarPageView>(defaultViewFor({ phone: isPhone, roles, portalOnly }))
  const defaultLens = useRef<CalendarLens>(defaultLensFor({ roles, portalOnly }))
  const view: CalendarPageView = search.view ?? defaultView.current
  const lens: CalendarLens = search.lens ?? defaultLens.current
  const todayBs = bsOf(today) ?? { year: 2083, month: 1, day: 1 }
  const date = parseBsDay(search.date) ?? todayBs
  const selectedAd = adOf(date)
  const month: BsMonth = { year: date.year, month: date.month }
  const week = useMemo(() => weekDays(selectedAd), [selectedAd])
  const weekFirst = bsOf(week[0])
  const weekLast = bsOf(week[6])

  const permitted = useMemo(
    () =>
      schoolId ? restrictLayersByRole(roles, permittedLayers((action, resource) => check({ action, resource, schoolId }), isPortalOnly(user, schoolId))) : [],
    [check, schoolId, user, roles],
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
    [view, month.year, month.month, weekKey],
  )
  const calendar = useCalendarMonths(source, schoolId, months, shown, text.words)
  const currentYear = useQuery<CurrentYear>({ queryKey: currentAcademicYearKey(schoolId ?? ''), enabled: false }).data
  const yearRead = useCalendarYear(source, schoolId, view === 'year' ? date.year : null, shown, text.words)
  const first = view === 'year' ? yearRead.data : calendar.data[0]
  const daysOff = first?.schoolWeek ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !first.schoolWeek!.includes(d)) : [6]
  const span = view === 'week' ? { start: week[0], end: week[6] } : view === 'day' ? { start: selectedAd, end: selectedAd } : first?.range
  const term = first && span ? termFor(first.terms, view === 'schedule' ? today : span.start, span) : undefined
  // Month names the terms that cover the month shown (two across a term change, none outside the terms).
  const termName = view === 'month' ? (first && span ? text.list(termsIn(first.terms, span).map((x) => x.name)) || undefined : undefined) : term?.name
  const loading = calendar.isLoading || yearRead.isLoading
  const failed = calendar.isError || yearRead.isError
  const onWeek = view === 'week' && !!schoolId
  const onBell = view === 'week' || view === 'day'
  const access = useSchedulingAccess(schoolId)
  const dayDays = useMemo(() => Object.assign({}, ...calendar.data.map((d) => d.days)) as Record<string, DayStatus>, [calendar.data])
  const bell = useClassPeriods(schoolId ?? '', onWeek)
  const bellPeriods = useMemo(() => chooseBell(bell.data?.items ?? []), [bell.data])
  const ownRange = useTimetableRange(schoolId ?? '', { from: week[0], to: week[6], scope: 'me' }, onWeek && lens === 'classes' && !portalOnly)
  const ownPeriods = useMemo(
    () =>
      ownRange.items
        .filter((m) => m.startTime && m.endTime)
        .map((m) => ({ id: `${m.date}:${m.sectionId}:${m.classPeriodId}`, date: m.date, startTime: m.startTime!, endTime: m.endTime!, section: m.sectionName, room: m.room, course: m.courseName })),
    [ownRange.items],
  )
  const nowMinutes = useNowMinutes(onWeek && week.includes(today))
  const [findOpen, setFindOpen] = useState(false)

  const go = (patch: Partial<CalendarSearch>, replace = false) =>
    void navigate({ to: '/calendar', search: { ...search, ...patch }, replace })
  const goMonth = (next: BsMonth) =>
    go({ date: formatBsDay({ ...next, day: Math.min(date.day, getDaysInBSMonth(next.year, next.month)) }) })
  const goDay = (iso: string) => {
    const bs = bsOf(iso)
    if (bs) go({ date: formatBsDay(bs) })
  }
  const step = (by: 1 | -1) => {
    if (view === 'day') return goDay(addIsoDays(selectedAd, by))
    if (view === 'week') return goDay(addIsoDays(selectedAd, 7 * by))
    if (view === 'year') {
      const year = date.year + by
      if (!bsRange(year, date.month)) return
      return go({ date: formatBsDay({ year, month: date.month, day: Math.min(date.day, getDaysInBSMonth(year, date.month)) }) })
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
  const loaded = view === 'year' ? (yearRead.data?.events ?? []) : calendar.data.flatMap((d) => d.events)
  const openEvent = search.event ? (loaded.find((e) => e.id === search.event) ?? null) : null
  const look: QuickLookData | null = openEvent && {
    layer: openEvent.layer,
    type: t(`roles.${openEvent.role}`),
    title: openEvent.title,
    when: !openEvent.end || openEvent.end === openEvent.start ? `${text.weekday(openEvent.start, 'long')} ${text.bsDay(openEvent.start)}` : text.bsSpan(openEvent.start, openEvent.end),
    whenDetail: [
      !openEvent.end || openEvent.end === openEvent.start ? text.adDay(openEvent.start, true) : text.adSpan(openEvent.start, openEvent.end),
      openEvent.time && text.n(periodClockLabel(openEvent.time, text.lang)),
    ]
      .filter(Boolean)
      .join(' · '),
  }
  const closeLook = () => go({ event: undefined }, true)
  const weekEvents = useMemo(() => {
    const seen = new Set<string>()
    return calendar.data.flatMap((d) => d.events).filter((e) => !seen.has(e.id) && seen.add(e.id))
  }, [calendar.data])

  const closedDay = view === 'day' && dayDays[selectedAd] && !dayDays[selectedAd].instructional ? dayStatus(selectedAd, dayDays, weekEvents, text) : undefined

  const layers: CalendarLayer[] = inLens.map((id) => ({
    id,
    label: t(`layers.${id}`),
    role: LAYER_ROLE[id],
    on: shown.includes(id),
    group: LAYER_GROUP[id],
  }))
  // The term counts its own school days from the ledger, never the month's figure.
  const scheduleLedger = useMemo(
    () => (view === 'schedule' ? Object.assign({}, ...calendar.data.map((d) => d.days)) : undefined),
    [view, calendar.data],
  )
  // The term's figure comes from the months the list already loaded: shown only when they
  // cover the whole term, never guessed from part of it (and no extra read on this route).
  const termSchoolDays =
    view === 'schedule' && term && ledgerCovers(term.start, term.end, scheduleLedger)
      ? schoolDaysInRange(term.start, term.end, scheduleLedger)
      : undefined
  const periodSchoolDays =
    view === 'month' ? first?.schoolDays : view === 'schedule' ? termSchoolDays : undefined
  const schoolDaysText = periodSchoolDays != null ? t('schoolDays', { count: periodSchoolDays, n: text.n(periodSchoolDays) }) : null
  const viewChoices = (['day', 'week', 'month', 'year', 'schedule'] as const).map((id) => ({ id, label: t(`views.${id}`), current: id === view }))
  const dateMenu = (
    <DateMenu
      phone={isPhone}
      primary={view === 'day' ? `${text.weekday(selectedAd, 'long')} ${text.bsDay(selectedAd)}` : text.weekRange(week[0], week[6])}
      secondary={view === 'day' ? text.adDate(selectedAd) : text.adWeek(week[0], week[6])}
      label={t('week.pickDate')}
      viewsLabel={t('views.label')}
      month={month}
      today={today}
      selected={selectedAd}
      daysOff={daysOff}
      marks={first ? dayMarks(first.events) : undefined}
      views={viewChoices}
      onSelectDay={goDay}
      onMonthChange={goMonth}
      onChooseView={(v) => go({ view: v as CalendarPageView })}
    />
  )
  const subtitle = [termName, schoolDaysText].filter(Boolean).join(' · ')
  const lensOptions = lensOptionsFor(roles, portalOnly).map((id) => ({ id, word: lensWord(id, roles) }))
  const bar = inLens.length > 0 && (
    <CalendarBar
      compact={isPhone}
      lens={{ word: lensWord(lens, roles), options: lensOptions, onChange: chooseLens }}
      layers={inLens.map((id) => ({ id, on: shown.includes(id) }))}
      onToggleLayer={(id, on) => toggleLayer(id, on)}
      findLabel={view === 'day' ? t('bar.findDay') : undefined}
      find={{
        open: findOpen,
        query,
        onOpen: () => {
          pending.current = 'search'
          setFindOpen(true)
        },
        onClose: () => {
          setFindOpen(false)
          setQuery('')
        },
        onQuery: setQuery,
        inputRef: searchRef,
      }}
    />
  )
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

  const yearRange = bsRange(date.year)
  const schoolYear = schoolYearAround(currentYear, selectedAd)
  const schoolYearName = schoolYear ? academicYearLabel(schoolYear, 'bikram_sambat') || schoolYear.name : ''
  const yearSpan = schoolYear ? text.weekTitle(schoolYear.startDate, schoolYear.endDate) : yearRange ? text.adSpan(yearRange.start, yearRange.end) : ''
  const heading =
    view === 'week'
      ? text.weekTitle(week[0], week[6])
      : view === 'day'
        ? text.bsDay(selectedAd)
        : view === 'year'
          ? t('year.viewTitle', { year: text.n(schoolYearName || date.year) })
          : view === 'schedule'
            ? (term?.name ?? t('views.schedule'))
            : text.monthYear(month.year, month.month)
  const headingLine =
    onBell
      ? dateMenu
      : view === 'year' && yearRange
          ? yearSpan
          : view === 'schedule'
            ? [
                term
                  ? text.adSpan(term.start, term.end)
                  : first?.range
                    ? text.adSpan(first.range.start, first.range.end)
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
      const field = searchRef.current ?? viewRef.current?.querySelector<HTMLInputElement>('input[type="search"]')
      if (!field) return
      field.focus()
    }
    pending.current = null
  })

  useCalendarKeyboard({
    onToday: () => go({ date: formatBsDay(todayBs) }),
    onView: (v) => {
      if (v === view) return
      pending.current = 'view'
      go({ view: v })
    },
    onNext: () => step(1),
    onPrevious: () => step(-1),
    onSearch: () => {
      if (onBell && !isPhone) {
        pending.current = 'search'
        setFindOpen(true)
        return searchRef.current?.focus()
      }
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
  const subscribeDialog = subscribeOpen && schoolId && <SubscribeDialog schoolId={schoolId} formatDay={(iso) => text.bsDay(iso)} onClose={() => setSubscribeOpen(false)} />
  // A layer the server could not read (R4B-9) is named, never drawn as empty.
  const unavailable = [...new Set((view === 'year' ? [yearRead.data] : calendar.data).flatMap((d) => d?.unavailable ?? []))]
  const unavailableNote = !failed && unavailable.length > 0 && (
    <p role="status" className="mx-4 my-2 rounded-xl bg-[rgb(var(--state-warning-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
      {t('unavailable', { layers: text.list(unavailable.map((id) => t(`layers.${id}`))) })}
    </p>
  )
  const errorBanner = failed && (
    <div role="alert" className="mx-4 my-2 flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--state-danger-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
      <span>{t('error.title')}</span>
      <button
        type="button"
        onClick={() => {
          calendar.retry()
          yearRead.retry()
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
          data={calendar.data[0]}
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
      ) : view === 'week' ? (
        <WeekPane
          week={week}
          today={today}
          selected={selectedAd}
          daysOff={daysOff}
          events={weekEvents}
          bell={bellPeriods}
          own={ownPeriods}
          nowMinutes={nowMinutes}
          query={query}
          loading={loading}
          phone={isPhone}
          pickedId={search.event}
          look={look}
          onSelectDay={goDay}
          onSelectEvent={selectEvent}
          onCloseLook={closeLook}
        />
      ) : view === 'day' ? (
        <DayPane
          schoolId={schoolId}
          day={selectedAd}
          today={today}
          own={lens === 'classes' || !access.isLeader}
          query={query}
          phone={isPhone}
          closed={calendar.isLoading ? undefined : closedDay}
          lookId={search.event}
          onSelect={(id) => go({ event: id })}
          onCloseLook={closeLook}
        />
      ) : view === 'year' ? (
        <YearPane
          year={date.year}
          data={yearRead.data}
          today={today}
          loading={loading}
          onSelectMonth={(m) => go({ view: 'month', date: formatBsDay({ year: date.year, month: m, day: Math.min(date.day, getDaysInBSMonth(date.year, m)) }) })}
        />
      ) : (
        <SchedulePane
          months={calendar.data}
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

  const eventSheet = onBell ? null : <QuickLook sheet look={look} closeLabel={t('event.close')} onClose={closeLook} />

  if (isPhone) {
    return (
      <MobilePageFrame
        chrome="pushed"
        title={t('title')}
        subtitle={onBell ? undefined : subtitle || undefined}
        titleLine={
          onBell ? (
            <>
              <SchoolLine />
              {dateMenu}
            </>
          ) : undefined
        }
        back={{ label: tNav('phoneTabs.today'), href: '/home', onPress: () => void navigate({ to: '/home' }) }}
        trailing={
          inLens.length > 0 && !onBell ? (
            <IconButton icon={Layers} label={t('layers.title')} variant="ghost" size="icon" onClick={() => setSheetOpen(true)} />
          ) : undefined
        }
        accessory={
          onBell ? undefined : (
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
          )
        }
      >
        {errorBanner}
        {unavailableNote}
        {onBell && <div className="px-4 pb-3">{bar}</div>}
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
    )
  }

  const searchField = (
    <input
      // allow-native-form-control: the toolbar's search slot is a bare field, as in the kit
      ref={searchRef}
      type="search"
      value={query}
      aria-label={t('search.label')}
      placeholder={t('search.placeholder')}
      onChange={(e) => {
        setQuery(e.target.value)
        if (view !== 'schedule' && e.target.value.trim()) go({ view: 'schedule' })
      }}
      className="h-10 w-56 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))] px-3 text-base text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-secondary))]"
    />
  )

  const toolbarEl = (
    <CalendarToolbar
      month={view === 'month' ? month : undefined}
      title={view === 'month' ? undefined : onBell ? t('title') : heading}
      school={onBell && schoolUnderTitle ? <SchoolLine /> : undefined}
      subtitle={headingLine}
      term={onBell ? undefined : termName}
      schoolDays={view === 'month' ? (first?.schoolDays ?? undefined) : undefined}
      onToday={() => go({ date: formatBsDay(todayBs) })}
      onPrevious={() => step(-1)}
      onNext={() => step(1)}
      view={view}
      views={['day', 'week', 'month', 'year', 'schedule']}
      onViewChange={(v) => go({ view: v as CalendarPageView })}
      search={onBell ? undefined : searchField}
    />
  )

  return (
    <div className="flex min-h-[calc(100dvh-var(--shell-topbar-h,3.5rem))] flex-col">
      <CalendarShell
        className="flex-1"
        phoneView="schedule"
        onPhoneViewChange={() => undefined}
        sidebar={
          onBell ? undefined : (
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
          )
        }
        toolbar={
          onBell ? (
            <div className="flex flex-col gap-3">
              {toolbarEl}
              {bar}
            </div>
          ) : (
            toolbarEl
          )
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
  )
}
