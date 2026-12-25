/**
 * School profile (`/settings/school`; SS16, C-04, C-12, D-3): one page for the
 * school picked in the header. Who the school is (monogram, name, status,
 * type · place, code) with a Receipt preview, then its settings as read-first
 * groups, each edited in a side panel (`SchoolProfileGroups`): Identity,
 * Address and contact, Contact on documents, Principal signature, School day
 * and Attendance rules. Old links to About the school, Attendance and
 * Branding land on their section (`#identity`, `#attendance`).
 * - "Set up in Academics" links the school year, grades and rooms.
 * - A school setting up: "Get it ready", the activation checklist with one
 *   Next button.
 * - "Pause or close this school" at the bottom; Delete only while setting up.
 * No student, staff or class counts and no school-year strip (S2-13).
 *
 * Phones get the same groups in `phone/PhoneSchoolOverview` (G3).
 */
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, Building2, CalendarDays, CheckCircle2, ChevronRight, Circle, History, type LucideIcon, BadgeCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { localDigits } from '@edforge/date-utils'
import { Button, StatusWord, useBreakpoint } from '@edforge/ui'
import type { SchoolStatus } from '@edforge/types'
import { SettingsCard } from '@/components/settings/SettingsShared'
import { SchoolStatusActions, StatusDialog, useSchoolStatusMove } from '@/components/settings/school/SchoolStatusActions'
import { inSetupOrder } from '@/lib/settings/activation-order'
import { monogramOf } from '@/lib/shell-people'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'
import { cn } from '@/lib/utils'
import { PhoneSchoolOverview } from '../phone/PhoneSchoolOverview'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { yearSetupLink } from '@/pages/academics-setup/year/search'
import { useCachedYearLabel } from '@/lib/settings/cached-year'
import { SchoolPageFrame, useSchoolPage } from './useSchoolPage'
import { SchoolProfileGroups } from '@/components/settings/school/profile/SchoolProfileGroups'
import { useScrollToSection } from '@/components/settings/school/profile/profile-hooks'
import { ReceiptPreviewButton } from '@/components/settings/school/profile/ReceiptPreviewButton'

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

function Identity({ school, schoolId }: { school: SchoolRecord; schoolId: string }) {
  const { t } = useTranslation('settings')
  const a = school.address
  const place = [a?.municipality || a?.city, a?.district || a?.state].filter(Boolean).join(', ')
  return (
    <SettingsCard>
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="grid h-16 w-16 flex-none place-items-center rounded-2xl bg-[rgb(var(--tint-soft))] text-xl font-bold text-[rgb(var(--tint-ink))]">
          {monogramOf(school.name)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="m-0 text-xl font-semibold text-[rgb(var(--text-primary))]">{school.name}</h2>
            <StatusWord tone={SCHOOL_STATUS_TONE[school.status] ?? 'neutral'} label={t(`schoolPages.overview.status.${school.status}`, { defaultValue: t(`organization.page.statuses.${school.status}`) })} />
          </div>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {[school.code, school.type ? t(`schoolProfile.types.${school.type}`, { defaultValue: '' }) : '', place].filter(Boolean).join(' · ')}
          </p>
        </div>
        <ReceiptPreviewButton school={school} schoolId={schoolId} />
      </div>
    </SettingsCard>
  )
}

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
            className="inline-flex h-10 items-center self-start rounded-lg bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))] no-underline hover:bg-[rgb(var(--tint-hover))]"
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

function AreaCard({
  to,
  search,
  icon,
  title,
  summary,
  chip,
  where,
}: {
  to: string
  search?: object
  icon: LucideIcon
  title: string
  summary: string
  chip?: { text: string; tone: 'done' | 'todo' }
  /** The module the row opens, shown before the chevron ("Academics"). */
  where?: string
}) {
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
      {where && <span className="flex-none text-sm text-[rgb(var(--text-secondary))]">{where}</span>}
      <ChevronRight className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
    </Link>
  )
}

const SECTION = 'flex flex-col gap-3'
const SECTION_HEADING = 'm-0 px-1 text-sm font-semibold text-[rgb(var(--text-secondary))]'

function ChangeHistory({ schoolId }: { schoolId: string }) {
  const { t } = useTranslation('settings')
  return (
    <AreaCard
      to="/settings/audit"
      search={{ school: schoolId }}
      icon={History}
      title={t('schoolPages.overview.areas.history')}
      summary={t('schoolPages.overview.areas.historySub')}
    />
  )
}

/** The school's setup that lives in Academics (D1): linked, never repeated here. */
function SetUpInAcademics({ school, schoolId, language }: { school: SchoolRecord; schoolId: string; language: string }) {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const canSeeGrades = usePermission('view', 'grades', schoolId)
  const year = useCachedYearLabel(school, schoolId, language)
  const grades = school.enabledGradeLevels?.length ?? 0
  const academics = tNav('academics')
  const setUp = yearSetupLink()
  return (
    <section aria-label={t('schoolPages.overview.setUp.title')} className={SECTION}>
      <h2 className={SECTION_HEADING}>{t('schoolPages.overview.setUp.title')}</h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {canSetUp && (
          <AreaCard
            {...setUp}
            icon={CalendarDays}
            title={t('schoolPages.overview.setUp.year')}
            summary={year ? t('schoolPages.overview.setUp.yearOpen', { year }) : t('schoolPages.overview.setUp.yearSub')}
            where={academics}
          />
        )}
        <AreaCard
          to="/academics/setup/classes"
          icon={BookOpen}
          title={t('schoolPages.overview.areas.grades')}
          summary={grades ? t('schoolPages.overview.chip.grades', { count: grades, n: localDigits(String(grades), language) }) : t('schoolPages.overview.areas.gradesSub')}
          chip={grades ? undefined : { text: t('schoolPages.overview.chip.notSet'), tone: 'todo' }}
          where={academics}
        />
        <AreaCard to="/academics/setup/rooms" icon={Building2} title={t('schoolPages.overview.areas.rooms')} summary={t('schoolPages.overview.areas.roomsSub')} where={academics} />
        {canSeeGrades && (
          <AreaCard to="/academics/classrooms" search={{ tab: 'grading' }} icon={BadgeCheck} title={t('schoolPages.overview.areas.grading')} summary={t('schoolPages.overview.areas.gradingSub')} where={academics} />
        )}
      </div>
    </section>
  )
}

export default function SchoolOverviewPage() {
  const layout = useBreakpoint()
  return layout === 'phone' ? <PhoneSchoolOverview /> : <DesktopSchoolOverview />
}

function DesktopSchoolOverview() {
  const { t, i18n } = useTranslation('settings')
  const page = useSchoolPage()
  const language = i18n.language === 'ne' ? 'ne' : 'en'
  useScrollToSection(!!page.school)
  return (
    <SchoolPageFrame page={page} title={t('schoolPages.overview.title')} lead={t('schoolPages.profile.lead')}>
      {(school, schoolId) => (
        <>
          <Identity school={school} schoolId={schoolId} />
          {school.status === 'setup' && <GetItReady schoolId={schoolId} name={school.name} isAdmin={page.isAdmin} language={language} />}
          <SchoolProfileGroups school={school} schoolId={schoolId} isAdmin={page.isAdmin} />
          <SetUpInAcademics school={school} schoolId={schoolId} language={language} />
          {page.isAdmin && <ChangeHistory schoolId={schoolId} />}
          {page.isAdmin && <SchoolStatusActions schoolId={schoolId} name={school.name} status={school.status as SchoolStatus} />}
        </>
      )}
    </SchoolPageFrame>
  )
}
