/**
 * School overview (`/settings/school`, SS16): the header's school at a glance.
 * - Identity: logo tile, name, status, code · type · place, and counts of
 *   students, staff and classes from the hierarchy ("—" when not served).
 * - An open school: for organization admins, the next steps (first course,
 *   staff, classroom, student and fee) until each exists; then the year as a YearStrip with Term N of M, Today and school
 *   days to go, then four facts (school days, holidays, exam weeks, school day
 *   hours). A school setting up: "Get it ready", the activation checklist with
 *   one Next button, in place of the year.
 * - Six area cards, each with a coloured icon tile, a one-line summary, a state
 *   chip in words and a chevron.
 * - "Pause or close this school" at the bottom; Delete only while setting up.
 *
 * Phones get the grouped school page in `phone/PhoneSchoolOverview` (G3).
 */
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Building2, CheckCircle2, ChevronRight, Circle, ClipboardCheck, History, Info, Palette, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { academicYearLabel, formatSchoolDate, formatSchoolTime, localDigits, schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { Button, StatusBadge } from '@edforge/ui'
import type { HierarchyNode } from '@aibrains/shared-types'
import type { SchoolStatus } from '@edforge/types'
import { YearStrip, type CalendarSystem } from '@/components/calendar'
import { SettingsCard } from '@/components/settings/SettingsShared'
import { SchoolStatusActions, StatusDialog, useSchoolStatusMove } from '@/components/settings/school/SchoolStatusActions'
import { NextSteps } from '@/components/settings/school/NextSteps'
import { inSetupOrder } from '@/lib/settings/activation-order'
import { useOrganizationHierarchy } from '@/hooks/useEducationOrgs'
import { examWeeks, termNumberOn, useSchoolYearData } from '@/lib/settings/school-year'
import { monogramOf } from '@/lib/shell-people'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'
import { cn } from '@/lib/utils'
import { useShellLayout } from '@/hooks/useShellLayout'
import { PhoneSchoolOverview } from '../phone/PhoneSchoolOverview'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { yearSetupLink } from '@/pages/academics-setup/year/search'
import { SchoolPageFrame, useSchoolPage } from './useSchoolPage'

/** The old-planner step that meets each activation requirement (`yearSetupLink` maps it into Academics). */
const REQUIREMENT_STEP: Record<string, string> = {
  current_academic_year: 'dates',
  academic_year_active: 'dates',
  grading_periods: 'terms',
  calendar_generated: 'holidays',
  bell_schedule: 'day',
}
const KNOWN_REQUIREMENTS = new Set(Object.keys(REQUIREMENT_STEP))

const TILE = 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]'

function IconTile({ icon: Icon, size = 'md' }: { icon: LucideIcon; size?: 'md' | 'lg' }) {
  return (
    <span aria-hidden="true" className={cn('grid flex-none place-items-center rounded-xl', size === 'lg' ? 'h-14 w-14' : 'h-10 w-10', TILE)}>
      <Icon className={size === 'lg' ? 'h-7 w-7' : 'h-5 w-5'} />
    </span>
  )
}

/** The school's node in the hierarchy, for its counts. */
function findNode(nodes: readonly HierarchyNode[], id: string): HierarchyNode | null {
  for (const n of nodes) {
    if (n.id === id) return n
    const inner = findNode(n.children ?? [], id)
    if (inner) return inner
  }
  return null
}

function Identity({ school, isAdmin, language }: { school: SchoolRecord; isAdmin: boolean; language: string }) {
  const { t } = useTranslation('settings')
  // The hierarchy answers organization admins only; everyone else sees "—".
  const hierarchy = useOrganizationHierarchy(isAdmin)
  const tree = hierarchy.data
  const node = tree ? findNode([...(tree.sea ? [tree.sea] : []), ...tree.educationServiceCenters, ...tree.unassigned], school.id) : null
  const count = (n: number | undefined) => (typeof n === 'number' ? localDigits(String(n), language) : null)
  const a = school.address
  const place = [a?.municipality || a?.city, a?.district || a?.state].filter(Boolean).join(', ')
  const counts: [string, string | null][] = [
    ['students', count(node?.studentCount)],
    ['staff', count(node?.staffCount)],
    ['classes', null],
  ]
  return (
    <SettingsCard>
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="grid h-16 w-16 flex-none place-items-center rounded-2xl bg-[rgb(var(--tint-soft))] text-xl font-bold text-[rgb(var(--tint-ink))]">
          {monogramOf(school.name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">{school.name}</h2>
            <StatusBadge tone={SCHOOL_STATUS_TONE[school.status] ?? 'neutral'}>{t(`schoolPages.overview.status.${school.status}`, { defaultValue: t(`organization.page.statuses.${school.status}`) })}</StatusBadge>
          </div>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {[school.code, school.type ? t(`schoolProfile.types.${school.type}`, { defaultValue: '' }) : '', place].filter(Boolean).join(' · ')}
          </p>
        </div>
        <dl className="m-0 flex flex-wrap gap-5">
          {counts.map(([key, value]) => (
            <div key={key} className="flex flex-col">
              <dt className="text-xs text-[rgb(var(--text-tertiary))]">{t(`schoolPages.overview.counts.${key}`)}</dt>
              <dd className="m-0 text-lg font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                {value ?? <span aria-label={t('schoolPages.overview.notServed')}>—</span>}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </SettingsCard>
  )
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-secondary))] px-4 py-3">
      <span className="text-xs text-[rgb(var(--text-tertiary))]">{label}</span>
      <span className="text-lg font-semibold tabular-nums text-[rgb(var(--text-primary))]">{value}</span>
    </div>
  )
}

const TERM_CHIP: Record<string, string> = {
  teal: 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]',
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  violet: 'bg-[rgb(var(--crayon-violet-soft))] text-[rgb(var(--crayon-violet-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
}

function ThisYear({ school, schoolId, language }: { school: SchoolRecord; schoolId: string; language: string }) {
  const { t } = useTranslation('settings')
  const settings = useSchoolSettings()
  const navigate = useNavigate()
  // The year is set up in Academics (S2-12): only people who may change the schedule get the link.
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const setUp = yearSetupLink()
  const calendar: CalendarSystem = school.calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const year = useSchoolYearData(schoolId, calendar, { holiday: t('calendar.unnamedHoliday'), event: t('calendar.unnamedEvent') })
  const config = useQuery({
    queryKey: ['schoolConfiguration', schoolId],
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: 5 * 60 * 1000,
  })
  const today = schoolToday(settings?.timezone)
  const n = (v: number | undefined) => (typeof v === 'number' ? localDigits(String(v), language) : <span aria-label={t('schoolPages.overview.notServed')}>—</span>)
  const clock = (hhmm?: string) => (hhmm ? formatSchoolTime(`1970-01-01T${hhmm}:00Z`, { timeZone: 'UTC', language }) : '')
  const c = (config.data ?? {}) as { startTime?: string; endTime?: string }

  if (!year.year?.startDate || !year.year?.endDate) {
    return (
      <SettingsCard title={t('schoolPages.overview.year.title')} description={t('schoolPages.overview.year.none')}>
        {canSetUp && (
          <Link to={setUp.to} search={setUp.search} className="self-start text-sm font-semibold text-[rgb(var(--tint-ink))]">
            {t('schoolPages.overview.year.setUp')}
          </Link>
        )}
      </SettingsCard>
    )
  }
  const termNo = termNumberOn(year.terms, today)
  const term = termNo ? year.terms[termNo - 1] : null
  return (
    <SettingsCard label={t('schoolPages.overview.year.title')} bodyClassName="gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 mr-auto text-base font-semibold text-[rgb(var(--text-primary))]">
          {t('schoolYearPage.yearTitle', { year: localDigits(yearLabel(year.year, calendar), language) })}
        </h2>
        {term && (
          <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', TERM_CHIP[term.color])}>
            {t('schoolPages.overview.year.term', { n: localDigits(String(termNo), language), of: localDigits(String(year.terms.length), language), name: term.name })}
          </span>
        )}
        <span className="rounded-full bg-[rgb(var(--tint-soft))] px-2.5 py-1 text-xs font-semibold text-[rgb(var(--tint-ink))]">
          {t('schoolPages.overview.year.today', { date: formatSchoolDate(today, 'medium', { calendar, language }) })}
        </span>
        {typeof year.stats?.instructionalDaysRemaining === 'number' && (
          <span className="rounded-full bg-[rgb(var(--background-tertiary))] px-2.5 py-1 text-xs font-semibold text-[rgb(var(--text-secondary))]">
            {t('schoolPages.overview.year.toGo', { count: year.stats.instructionalDaysRemaining, n: localDigits(String(year.stats.instructionalDaysRemaining), language) })}
          </span>
        )}
      </div>
      <YearStrip
        start={year.year.startDate}
        end={year.year.endDate}
        calendar={calendar}
        terms={year.terms}
        marks={year.marks}
        today={today}
        language={language}
        label={t('schoolPages.overview.year.title')}
        onSelectMonth={canSetUp ? () => void navigate(yearSetupLink('holidays')) : undefined}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact label={t('schoolPages.overview.facts.schoolDays')} value={n(year.stats?.instructionalDays)} />
        <Fact label={t('schoolPages.overview.facts.holidays')} value={n(year.stats?.holidays)} />
        <Fact label={t('schoolPages.overview.facts.examWeeks')} value={n(year.terms.length ? examWeeks(year.terms) : undefined)} />
        <Fact label={t('schoolPages.overview.facts.hours')} value={c.startTime && c.endTime ? `${clock(c.startTime)} – ${clock(c.endTime)}` : n(undefined)} />
      </div>
      {canSetUp && (
        <Link to={setUp.to} search={setUp.search} className="self-start text-sm font-semibold text-[rgb(var(--tint-ink))]">
          {t('schoolPages.overview.year.setUp')}
        </Link>
      )}
    </SettingsCard>
  )
}

/** "2083", never a generated slug. */
const yearLabel = (year: { name?: string; startDate?: string; endDate?: string }, calendar: CalendarSystem) => academicYearLabel(year, calendar) || year.name || ''

function GetItReady({ schoolId, name, isAdmin, language }: { schoolId: string; name: string; isAdmin: boolean; language: string }) {
  const { t } = useTranslation('settings')
  const [confirming, setConfirming] = useState(false)
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const requirements = useQuery({
    queryKey: ['activationRequirements', schoolId],
    queryFn: () => tenantService.getActivationRequirements(schoolId),
    staleTime: 30 * 1000,
  })
  const activate = useSchoolStatusMove(schoolId)
  // The server says which steps this school's archetype needs; show exactly those.
  const steps = inSetupOrder(requirements.data?.requirements ?? []).map((r) => ({ key: r.key, done: r.met === true }))
  const label = (key: string) => t(`schoolProfile.requirements.${KNOWN_REQUIREMENTS.has(key) ? key : 'other'}`)
  const next = steps.find((s) => !s.done)
  const done = steps.filter((s) => s.done).length
  return (
    <SettingsCard title={t('schoolPages.overview.ready.title')} description={requirements.data ? t(next ? 'schoolPages.overview.ready.sub' : 'schoolPages.overview.ready.subDone', { done: localDigits(String(done), language), total: localDigits(String(steps.length), language) }) : undefined}>
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        {steps.map((s, i) => (
          <li key={s.key} className={cn('flex items-center gap-2.5', s.done && 'text-[rgb(var(--text-secondary))]')}>
            {s.done ? (
              <CheckCircle2 className="h-5 w-5 flex-none text-[rgb(var(--state-success-fg))]" aria-hidden="true" />
            ) : (
              <Circle className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            )}
            <span className="flex-1">
              <span className="sr-only">{t(s.done ? 'schoolProfile.setup.done' : 'schoolProfile.setup.todo')}: </span>
              {t('schoolPages.overview.ready.step', { n: localDigits(String(i + 1), language) })} {label(s.key)}
            </span>
          </li>
        ))}
      </ol>
      {next ? (
        canSetUp && (
          <Link
            {...yearSetupLink(REQUIREMENT_STEP[next.key])}
            className="inline-flex h-10 items-center self-start rounded-lg bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))] no-underline hover:bg-[rgb(var(--action-primary-bg-hover))]"
          >
            {t('schoolPages.overview.ready.next', { step: label(next.key) })}
          </Link>
        )
      ) : isAdmin ? (
        <Button className="self-start" disabled={!requirements.data?.canActivate} onClick={() => setConfirming(true)}>
          {t('schoolProfile.setup.activate')}
        </Button>
      ) : (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('schoolProfile.setup.adminOpens')}</p>
      )}
      {confirming && (
        <StatusDialog
          move={'active' as SchoolStatus}
          name={name}
          busy={activate.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() => activate.mutate('active' as SchoolStatus, { onSuccess: () => setConfirming(false) })}
        />
      )}
    </SettingsCard>
  )
}

function AreaCard({ to, search, icon, title, summary, chip }: { to: string; search?: Record<string, string>; icon: LucideIcon; title: string; summary: string; chip?: { text: string; tone: 'done' | 'todo' } }) {
  return (
    <Link
      to={to as never}
      search={search as never}
      className="flex items-center gap-3.5 rounded-2xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] p-4 no-underline hover:border-[rgb(var(--tint))]"
    >
      <IconTile icon={icon} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold text-[rgb(var(--text-primary))]">{title}</span>
        <span className="text-sm text-[rgb(var(--text-secondary))]">{summary}</span>
      </span>
      {chip && (
        <span
          className={cn(
            'flex-none rounded-full px-2.5 py-1 text-xs font-semibold',
            chip.tone === 'done' ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
          )}
        >
          {chip.text}
        </span>
      )}
      <ChevronRight className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </Link>
  )
}

function Areas({ school, schoolId, isAdmin, language }: { school: SchoolRecord; schoolId: string; isAdmin: boolean; language: string }) {
  const { t } = useTranslation('settings')
  const config = useQuery({
    queryKey: ['schoolConfiguration', schoolId],
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: 5 * 60 * 1000,
  })
  const aboutComplete = !!(school.email && school.phone && (school.address?.street1 || school.address?.city || school.address?.municipality))
  const grades = school.enabledGradeLevels?.length ?? 0
  const policy = (config.data as { attendancePolicy?: string } | undefined)?.attendancePolicy
  const canSeeBranding = usePermission('view', 'branding', schoolId)
  return (
    <section aria-label={t('schoolPages.overview.areas.label')} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <AreaCard
        to="/settings/school/about"
        icon={Info}
        title={t('schoolPages.overview.areas.about')}
        summary={t('schoolPages.overview.areas.aboutSub')}
        chip={aboutComplete ? { text: t('schoolPages.overview.chip.complete'), tone: 'done' } : { text: t('schoolPages.overview.chip.missing'), tone: 'todo' }}
      />
      <AreaCard
        to="/academics/setup/grades"
        icon={BookOpen}
        title={t('schoolPages.overview.areas.grades')}
        summary={t('schoolPages.overview.areas.gradesSub')}
        chip={grades ? { text: t('schoolPages.overview.chip.grades', { count: grades, n: localDigits(String(grades), language) }), tone: 'done' } : { text: t('schoolPages.overview.chip.notSet'), tone: 'todo' }}
      />
      <AreaCard to="/academics/setup/rooms" icon={Building2} title={t('schoolPages.overview.areas.rooms')} summary={t('schoolPages.overview.areas.roomsSub')} />
      <AreaCard
        to="/settings/school/attendance"
        icon={ClipboardCheck}
        title={t('schoolPages.overview.areas.attendance')}
        summary={t('schoolPages.overview.areas.attendanceSub')}
        chip={policy ? { text: t(`schoolPages.overview.policy.${policy}`, { defaultValue: t('schoolPages.overview.chip.set') }), tone: 'done' } : { text: t('schoolPages.overview.chip.notSet'), tone: 'todo' }}
      />
      {canSeeBranding && <AreaCard to="/settings/branding" icon={Palette} title={t('schoolPages.overview.areas.branding')} summary={t('schoolPages.overview.areas.brandingSub')} />}
      {isAdmin && (
        <AreaCard
          to="/settings/audit"
          search={{ school: schoolId }}
          icon={History}
          title={t('schoolPages.overview.areas.history')}
          summary={t('schoolPages.overview.areas.historySub')}
        />
      )}
    </section>
  )
}

export default function SchoolOverviewPage() {
  const layout = useShellLayout()
  return layout === 'phone-portrait' || layout === 'phone-landscape' ? <PhoneSchoolOverview /> : <DesktopSchoolOverview />
}

function DesktopSchoolOverview() {
  const { t, i18n } = useTranslation('settings')
  const page = useSchoolPage()
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  return (
    <SchoolPageFrame page={page} title={t('schoolPages.overview.title')}>
      {(school, schoolId) => (
        <>
          <Identity school={school} isAdmin={page.isAdmin} language={language} />
          {school.status === 'setup' ? (
            <GetItReady schoolId={schoolId} name={school.name} isAdmin={page.isAdmin} language={language} />
          ) : (
            <>
              {page.isAdmin && school.status === 'active' && <NextSteps schoolId={schoolId} language={language} />}
              <ThisYear school={school} schoolId={schoolId} language={language} />
            </>
          )}
          <Areas school={school} schoolId={schoolId} isAdmin={page.isAdmin} language={language} />
          {page.isAdmin && <SchoolStatusActions schoolId={schoolId} name={school.name} status={school.status as SchoolStatus} />}
        </>
      )}
    </SchoolPageFrame>
  )
}
