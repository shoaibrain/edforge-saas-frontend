/**
 * `/calendar` (#717 CA-01, CA-02, CA-05, CA-06): the school calendar, read
 * only, on today's data (CalendarSource v1).
 *
 * Desktop and iPad: `CalendarShell` with the mini month and the Calendars list
 * in the sidebar, the toolbar, then Month (N1) or Schedule. Phone: a pushed
 * screen with the tab bar, Schedule (N6) by default or Month, and the
 * Calendars sheet (N7). Everything the person chose lives in the URL
 * (`school`, `view`, `date`, `layers`, `event`), so Back restores it; layer
 * choices are also kept per person and school.
 */
import { lazy, Suspense, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Layers } from 'lucide-react'
import {
  CalendarShell,
  CalendarToolbar,
  EmptyState,
  IconButton,
  LayerList,
  MiniMonth,
  MobilePageFrame,
  SegmentedControl,
  Sheet,
  useIsPhone,
  type CalendarEvent,
  type CalendarLayer,
} from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { bsOf, bsToAD, getDaysInBSMonth, useSchoolToday, type CalendarCell } from '@edforge/date-utils'
import { useAuthStore } from '../../stores/auth.store'
import { useAppStore } from '../../stores/app.store'
import { canOpenSchool, isPortalOnly } from '../../lib/calendar/access'
import {
  LAYER_ROLE,
  permittedLayers,
  readStoredLayers,
  visibleLayers,
  writeStoredLayers,
} from '../../lib/calendar/layers'
import { formatBsDay, formatLayers, parseBsDay, parseLayers, type CalendarPageView, type CalendarSearch, type LayerId } from '../../lib/calendar/search'
import { termFor, type LayeredEvent } from '../../lib/calendar/source'
import { createV1Source } from '../../lib/calendar/v1'
import { shiftMonth, useCalendarMonths, type BsMonth } from '../../lib/calendar/useCalendarRanges'
import { usePageText } from './text'
import { dayMarks } from './marks'

const MonthPane = lazy(() => import('./MonthPane'))
const SchedulePane = lazy(() => import('./SchedulePane'))

const SCHEDULE_MONTHS = 3
const pad = (n: number) => String(n).padStart(2, '0')

function adOf(bs: { year: number; month: number; day: number }): string {
  const d = bsToAD(bs)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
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
            <dd className="m-0 text-[rgb(var(--text-primary))]">{text.bsSpan(event.start, event.end)}</dd>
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
  const isPhone = useIsPhone()
  const today = useSchoolToday()
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const check = usePermissionCheck()
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)

  const schoolId = search.school && canOpenSchool(user, search.school) ? search.school : activeSchoolId
  const view: CalendarPageView = search.view ?? (isPhone ? 'schedule' : 'month')
  const todayBs = bsOf(today) ?? { year: 2083, month: 1, day: 1 }
  const date = parseBsDay(search.date) ?? todayBs
  const selectedAd = adOf(date)
  const month: BsMonth = { year: date.year, month: date.month }

  const permitted = useMemo(
    () => (schoolId ? permittedLayers((action, resource) => check({ action, resource, schoolId }), isPortalOnly(user, schoolId)) : []),
    [check, schoolId, user],
  )
  const stored = useMemo(() => (user && schoolId ? readStoredLayers(user.id, schoolId) : null), [user, schoolId])
  const shown = useMemo(() => visibleLayers(parseLayers(search.layers), stored, permitted), [search.layers, stored, permitted])

  const source = useMemo(() => createV1Source(text.words, text.lang), [text])
  const months = useMemo(
    () => (view === 'schedule' ? Array.from({ length: SCHEDULE_MONTHS }, (_, i) => shiftMonth(month, i)) : [month]),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the month's numbers are its identity
    [view, month.year, month.month],
  )
  const calendar = useCalendarMonths(source, schoolId, months, shown, text.words)
  const first = calendar.data[0]
  const daysOff = first?.schoolWeek ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !first.schoolWeek!.includes(d)) : [6]
  const term = first ? termFor(first.terms, today, first.range) : undefined

  const go = (patch: Partial<CalendarSearch>, replace = false) =>
    void navigate({ to: '/calendar', search: { ...search, ...patch }, replace })
  const goMonth = (next: BsMonth) =>
    go({ date: formatBsDay({ ...next, day: Math.min(date.day, getDaysInBSMonth(next.year, next.month)) }) })
  const goDay = (iso: string) => {
    const bs = bsOf(iso)
    if (bs) go({ date: formatBsDay(bs) })
  }
  const selectEvent = (event: CalendarEvent) => go({ event: event.id })
  const toggleLayer = (id: string, on: boolean) => {
    const next = on ? [...shown, id as LayerId] : shown.filter((l) => l !== id)
    if (user && schoolId) writeStoredLayers(user.id, schoolId, next)
    go({ layers: formatLayers(next) }, true)
  }
  const openEvent = search.event ? (calendar.data.flatMap((d) => d.events).find((e) => e.id === search.event) ?? null) : null

  const layers: CalendarLayer[] = permitted.map((id) => ({
    id,
    label: t(`layers.${id}`),
    role: LAYER_ROLE[id],
    on: shown.includes(id),
    group: 'school',
  }))
  const footer = t('layers.footer')
  const subtitle = [term?.name, view === 'month' && first?.schoolDays != null ? t('schoolDays', { count: first.schoolDays, n: text.n(first.schoolDays) }) : null]
    .filter(Boolean)
    .join(' · ')

  const errorBanner = calendar.isError && (
    <div role="alert" className="mx-4 my-2 flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--state-danger-bg)/0.18)] px-4 py-2 text-sm text-[rgb(var(--state-danger-fg))]">
      <span>{t('error.title')}</span>
      <button type="button" onClick={calendar.retry} className="min-h-11 rounded-lg px-2 font-semibold">
        {t('error.retry')}
      </button>
    </div>
  )

  const pane = !schoolId ? (
    <EmptyState title={t('noSchool')} />
  ) : permitted.length === 0 ? (
    <EmptyState title={t('noLayers')} />
  ) : (
    <Suspense fallback={<div aria-busy="true" className="min-h-40" />}>
      {view === 'month' ? (
        <MonthPane
          month={month}
          data={first}
          today={today}
          selected={selectedAd}
          daysOff={daysOff}
          phone={isPhone}
          loading={calendar.isLoading}
          onSelectDay={goDay}
          onSelectEvent={selectEvent}
          onMonthChange={goMonth}
        />
      ) : (
        <SchedulePane
          months={calendar.data}
          today={today}
          query={query}
          onQuery={setQuery}
          phone={isPhone}
          loading={calendar.isLoading}
          onSelectEvent={selectEvent}
        />
      )}
    </Suspense>
  )

  const eventSheet = <EventSheet event={openEvent} onClose={() => go({ event: undefined }, true)} />

  if (isPhone) {
    return (
      <MobilePageFrame
        chrome="pushed"
        title={t('title')}
        subtitle={subtitle || undefined}
        back={{ label: tNav('phoneTabs.today'), href: '/home', onPress: () => void navigate({ to: '/home' }) }}
        trailing={
          permitted.length > 0 ? (
            <IconButton icon={Layers} label={t('layers.title')} variant="ghost" size="icon" onClick={() => setSheetOpen(true)} />
          ) : undefined
        }
        accessory={
          <SegmentedControl
            aria-label={t('views.label')}
            className="w-full [&>button]:flex-1"
            tabs={[
              { id: 'schedule', label: t('views.schedule') },
              { id: 'month', label: t('views.month') },
            ]}
            value={view}
            onChange={(v) => go({ view: v as CalendarPageView })}
          />
        }
      >
        {errorBanner}
        {pane}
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
          <LayerList variant="sheet" layers={layers} onToggle={toggleLayer} footer={footer} />
        </Sheet>
        {eventSheet}
      </MobilePageFrame>
    )
  }

  const searchField = (
    <input
      type="search"
      value={query}
      aria-label={t('search.label')}
      placeholder={t('search.placeholder')}
      onChange={(e) => {
        setQuery(e.target.value)
        if (view !== 'schedule' && e.target.value.trim()) go({ view: 'schedule' })
      }}
      className="h-10 w-56 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))] px-3 text-base text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-tertiary))]"
    />
  )

  return (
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
            {permitted.length > 0 && <LayerList layers={layers} onToggle={toggleLayer} footer={footer} />}
          </>
        }
        toolbar={
          <CalendarToolbar
            month={view === 'month' ? month : undefined}
            title={view === 'schedule' ? text.monthYear(month.year, month.month) : undefined}
            term={term?.name}
            schoolDays={view === 'month' ? (first?.schoolDays ?? undefined) : undefined}
            onToday={() => go({ date: formatBsDay(todayBs) })}
            onPrevious={() => goMonth(shiftMonth(month, -1))}
            onNext={() => goMonth(shiftMonth(month, 1))}
            view={view}
            views={['month', 'schedule']}
            onViewChange={(v) => go({ view: v as CalendarPageView })}
            search={searchField}
          />
        }
      >
        {errorBanner}
        {pane}
      </CalendarShell>
      {eventSheet}
    </div>
  )
}
