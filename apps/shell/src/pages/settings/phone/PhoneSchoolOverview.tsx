/**
 * The school's page on a phone (G3, #717 plan §4 A1; SH-11): a focused
 * screen on the header's school.
 * - Identity: a 56px monogram beside the full name (wraps, never cut), and a
 *   status dot and word · place · code.
 * - Counts (Students, Staff) only when the hierarchy returned them; it
 *   answers organization admins only, so others see no counts. Classes have
 *   no source yet and are left out.
 * - This school year: "2083 · Term 3 of 4", the year as a Meter with term
 *   gaps and a Today marker, and the school days to go. It links to the year's
 *   setup in Academics, for people who may change the schedule (S2-12). A
 *   school setting up shows "Get it ready" in its place.
 * - This school's settings, then "Pause or close this school".
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, ChevronRight, Circle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { academicYearLabel, formatSchoolDate, localDigits, schoolToday, useSchoolSettings } from '@edforge/date-utils'
import { Button, GroupedList, ListRow, Meter, Sheet } from '@edforge/ui'
import type { HierarchyNode } from '@aibrains/shared-types'
import type { SchoolStatus } from '@edforge/types'
import { monthTitle, monthsBetween, type CalendarSystem } from '@/components/calendar'
import { DeleteDialog, StatusDialog, statusChoices, useDeleteSchool, useSchoolStatusMove } from '@/components/settings/school/SchoolStatusActions'
import { useOrganizationHierarchy } from '@/hooks/useEducationOrgs'
import { inSetupOrder } from '@/lib/settings/activation-order'
import { termNumberOn, useSchoolYearData } from '@/lib/settings/school-year'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { yearSetupHref, yearSetupLink } from '@/pages/academics-setup/year/search'
import { useSchoolPage } from '../school/useSchoolPage'
import { PhoneSchoolPageFrame, SchoolMonogram } from './shared'

/** The old-planner step that meets each activation requirement (`yearSetupLink` maps it into Academics). */
const REQUIREMENT_STEP: Record<string, string> = {
  current_academic_year: 'dates',
  academic_year_active: 'dates',
  grading_periods: 'terms',
  calendar_generated: 'holidays',
  bell_schedule: 'day',
}

const DOT: Record<string, string> = {
  success: 'bg-[rgb(var(--state-success-mark))]',
  warning: 'bg-[rgb(var(--state-warning-mark))]',
  neutral: 'bg-[rgb(var(--state-neutral-mark))]',
}

const DAY = 86_400_000
const CARD = 'flex flex-col gap-3 px-4 py-3 text-[rgb(var(--text-primary))]'
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)

function findNode(nodes: readonly HierarchyNode[], id: string): HierarchyNode | null {
  for (const n of nodes) {
    if (n.id === id) return n
    const inner = findNode(n.children ?? [], id)
    if (inner) return inner
  }
  return null
}

function useLanguage() {
  const { i18n } = useTranslation('settings')
  return i18n.language === 'ne' ? 'ne' : 'en'
}

function Identity({ school }: { school: SchoolRecord }) {
  const { t } = useTranslation('settings')
  const language = useLanguage()
  const a = school.address
  const place = a?.municipality || a?.city || a?.district || ''
  const status = t(`schoolPages.overview.status.${school.status}`, { defaultValue: '' })
  const tone = SCHOOL_STATUS_TONE[school.status] ?? 'neutral'
  return (
    <p className="m-0 -mt-3 flex flex-wrap items-center gap-x-1.5 px-1 text-sm text-[rgb(var(--text-secondary))]">
      {status && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[tone] ?? DOT.neutral}`} />
          {status}
        </span>
      )}
      {[place, school.code ? t('schoolPages.phone.code', { code: localDigits(school.code, language) }) : ''].filter(Boolean).map((part) => (
        <span key={part}>· {part}</span>
      ))}
    </p>
  )
}

function Counts({ school, isAdmin }: { school: SchoolRecord; isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const language = useLanguage()
  const hierarchy = useOrganizationHierarchy(isAdmin)
  const tree = hierarchy.data
  const node = tree ? findNode([...(tree.sea ? [tree.sea] : []), ...tree.educationServiceCenters, ...tree.unassigned], school.id) : null
  const counts = (
    [
      ['students', node?.studentCount],
      ['staff', node?.staffCount],
    ] as const
  ).filter((c): c is readonly ['students' | 'staff', number] => typeof c[1] === 'number')
  if (counts.length === 0) return null
  return (
    <dl className="m-0 flex divide-x divide-[rgb(var(--border-primary)/0.15)] rounded-xl bg-[rgb(var(--background-secondary))] py-3">
      {counts.map(([key, value]) => (
        <div key={key} className="flex flex-1 flex-col-reverse items-center">
          <dt className="text-sm text-[rgb(var(--text-secondary))]">{t(`schoolPages.overview.counts.${key}`)}</dt>
          <dd className="m-0 text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{localDigits(String(value), language)}</dd>
        </div>
      ))}
    </dl>
  )
}

function ThisYear({ school, schoolId }: { school: SchoolRecord; schoolId: string }) {
  const { t } = useTranslation('settings')
  const language = useLanguage()
  const navigate = useNavigate()
  const settings = useSchoolSettings()
  const calendar: CalendarSystem = school.calendarSystem === 'gregorian' ? 'gregorian' : 'bikram_sambat'
  const data = useSchoolYearData(schoolId, calendar, { holiday: t('calendar.unnamedHoliday'), event: t('calendar.unnamedEvent') })
  // The year is set up in Academics (S2-12): only people who may change the schedule get the link.
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const open = () => void navigate(yearSetupLink())
  const start = data.year?.startDate?.slice(0, 10)
  const end = data.year?.endDate?.slice(0, 10)

  if (!start || !end) {
    if (data.isLoading) return null
    return (
      <GroupedList header={t('schoolPages.overview.year.title')} footer={t('schoolPages.overview.year.none')}>
        {canSetUp && <ListRow title={t('schoolPages.overview.year.setUp')} href={yearSetupHref()} onPress={open} />}
      </GroupedList>
    )
  }

  const today = schoolToday(settings?.timezone)
  const n = (v: number) => localDigits(String(v), language)
  const year = localDigits(academicYearLabel(data.year ?? {}, calendar) || data.year?.name || '', language)
  const termNo = termNumberOn(data.terms, today)
  const total = Math.max(daysBetween(start, end), 1)
  const elapsed = Math.min(Math.max(daysBetween(start, today), 0), total)
  const months = monthsBetween(start, end, calendar)
  const first = months[0] ? monthTitle(months[0], calendar, language).name : ''
  const last = months.length ? monthTitle(months[months.length - 1], calendar, language).name : ''
  const toGo = data.stats?.instructionalDaysRemaining
  const title = termNo ? t('schoolPages.phone.yearTerm', { year, n: n(termNo), of: n(data.terms.length) }) : year
  const todayLabel = t('schoolPages.overview.year.today', { date: formatSchoolDate(today, 'medium', { calendar, language }) })

  const card = (
    <>
      <span className="flex items-baseline gap-2">
        <b className="min-w-0 flex-1 text-lg font-semibold">{title}</b>
        {canSetUp && (
          <span className="flex flex-none items-center text-sm text-[rgb(var(--text-secondary))]">
            {t('schoolPages.phone.calendar')}
            <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 text-[rgb(var(--text-tertiary))]" />
          </span>
        )}
      </span>
      <span className="flex flex-col">
        <Meter
          value={elapsed}
          max={total}
          tone="neutral"
          segments={data.terms.slice(0, -1).map((term) => daysBetween(start, term.end) + 1)}
          marker={today >= start && today <= end ? { at: elapsed, label: todayLabel } : undefined}
          label={title}
        />
        <span aria-hidden="true" className="flex justify-between text-xs text-[rgb(var(--text-secondary))]">
          <span>{first}</span>
          <span>{last}</span>
        </span>
      </span>
      {typeof toGo === 'number' && <span className="text-base">{t('schoolPages.overview.year.toGo', { count: toGo, n: n(toGo) })}</span>}
    </>
  )

  return (
    <GroupedList header={t('schoolPages.overview.year.title')}>
      <li>
        {canSetUp ? (
          <a
            href={yearSetupHref()}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              open()
            }}
            className={`${CARD} no-underline active:bg-[rgb(var(--background-tertiary))]`}
          >
            {card}
          </a>
        ) : (
          <div className={CARD}>{card}</div>
        )}
      </li>
    </GroupedList>
  )
}

function GetItReady({ schoolId, name, isAdmin }: { schoolId: string; name: string; isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const [confirming, setConfirming] = useState(false)
  const language = useLanguage()
  const navigate = useNavigate()
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const requirements = useQuery({
    queryKey: ['activationRequirements', schoolId],
    queryFn: () => tenantService.getActivationRequirements(schoolId),
    staleTime: 30 * 1000,
  })
  const activate = useSchoolStatusMove(schoolId)
  const steps = inSetupOrder(requirements.data?.requirements ?? []).map((r) => ({ key: r.key, done: r.met === true }))
  const label = (key: string) => t(`schoolProfile.requirements.${key in REQUIREMENT_STEP ? key : 'other'}`)
  const next = steps.find((s) => !s.done)
  const done = steps.filter((s) => s.done).length
  if (!requirements.data) return null
  return (
    <div className="flex flex-col gap-3">
      <GroupedList
        header={t('schoolPages.overview.ready.title')}
        footer={t(next ? 'schoolPages.overview.ready.sub' : 'schoolPages.overview.ready.subDone', { done: localDigits(String(done), language), total: localDigits(String(steps.length), language) })}
      >
        {steps.map((s) => (
          <ListRow
            key={s.key}
            leading={
              s.done ? (
                <CheckCircle2 className="h-5 w-5 text-[rgb(var(--state-success-fg))]" aria-label={t('schoolProfile.setup.done')} />
              ) : (
                <Circle className="h-5 w-5 text-[rgb(var(--text-tertiary))]" aria-label={t('schoolProfile.setup.todo')} />
              )
            }
            title={label(s.key)}
            href={canSetUp ? yearSetupHref(REQUIREMENT_STEP[s.key]) : undefined}
            onPress={canSetUp ? () => void navigate(yearSetupLink(REQUIREMENT_STEP[s.key])) : undefined}
          />
        ))}
      </GroupedList>
      {next ? (
        canSetUp && (
          <Button size="lg" onClick={() => void navigate(yearSetupLink(REQUIREMENT_STEP[next.key]))}>
            {t('schoolPages.overview.ready.next', { step: label(next.key) })}
          </Button>
        )
      ) : isAdmin ? (
        <Button size="lg" disabled={!requirements.data.canActivate} onClick={() => setConfirming(true)}>
          {t('schoolProfile.setup.activate')}
        </Button>
      ) : (
        <p className="m-0 px-4 text-sm text-[rgb(var(--text-secondary))]">{t('schoolProfile.setup.adminOpens')}</p>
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
    </div>
  )
}

function Areas({ school, schoolId, isAdmin }: { school: SchoolRecord; schoolId: string; isAdmin: boolean }) {
  const { t } = useTranslation('settings')
  const language = useLanguage()
  const navigate = useNavigate()
  const config = useQuery({
    queryKey: ['schoolConfiguration', schoolId],
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: 5 * 60 * 1000,
  })
  const missing = !school.phone
    ? 'phoneMissing'
    : !school.email
      ? 'emailMissing'
      : !(school.address?.street1 || school.address?.city || school.address?.municipality)
        ? 'addressMissing'
        : null
  const grades = school.enabledGradeLevels?.length ?? 0
  const policy = (config.data as { attendancePolicy?: string } | undefined)?.attendancePolicy
  const go = (to: string, search?: Record<string, string>) => () => void navigate({ to: to as never, search: search as never })
  return (
    <GroupedList header={t('schoolPages.overview.areas.label')}>
      <ListRow
        title={t('schoolPages.overview.areas.about')}
        value={missing ? <span className="font-medium text-[rgb(var(--state-warning-fg))]">{t(`schoolPages.phone.${missing}`)}</span> : undefined}
        href="/settings/school/about"
        onPress={go('/settings/school/about')}
      />
      <ListRow
        title={t('schoolPages.overview.areas.grades')}
        value={grades ? t('schoolPages.overview.chip.grades', { count: grades, n: localDigits(String(grades), language) }) : t('schoolPages.overview.chip.notSet')}
        href="/academics/setup/grades"
        onPress={go('/academics/setup/grades')}
      />
      <ListRow title={t('schoolPages.overview.areas.rooms')} href="/academics/setup/rooms" onPress={go('/academics/setup/rooms')} />
      <ListRow
        title={t('schoolPages.overview.areas.attendance')}
        value={policy ? t(`schoolPages.overview.policy.${policy}`, { defaultValue: t('schoolPages.overview.chip.set') }) : undefined}
        href="/settings/school/attendance"
        onPress={go('/settings/school/attendance')}
      />
      {isAdmin && (
        <ListRow title={t('schoolPages.overview.areas.history')} href={`/settings/audit?school=${schoolId}`} onPress={go('/settings/audit', { school: schoolId })} />
      )}
    </GroupedList>
  )
}

function PauseOrClose({ school, schoolId }: { school: SchoolRecord; schoolId: string }) {
  const { t } = useTranslation('settings')
  const [open, setOpen] = useState(false)
  const [move, setMove] = useState<SchoolStatus | null>(null)
  const [deleting, setDeleting] = useState(false)
  const moveMutation = useSchoolStatusMove(schoolId)
  const deleteMutation = useDeleteSchool(schoolId)
  const { moves, canDelete } = statusChoices(school.status as SchoolStatus)
  if (moves.length === 0 && !canDelete) return null
  const pick = (next: () => void) => () => {
    setOpen(false)
    next()
  }
  return (
    <>
      <GroupedList aria-label={t('schoolPages.overview.careful.title')} footer={t('schoolPages.overview.careful.sub')}>
        <ListRow title={<span className="text-[rgb(var(--tint-ink))]">{t('schoolPages.overview.careful.title')}</span>} accessory="none" onPress={() => setOpen(true)} />
      </GroupedList>
      <Sheet open={open} onClose={() => setOpen(false)} title={t('schoolPages.overview.careful.title')} description={t('schoolPages.overview.careful.sub')} padded={false} closeOnBack>
        <GroupedList variant="plain" aria-label={t('schoolPages.overview.careful.title')} className="pb-2">
          {moves.map((m) => (
            <ListRow key={m} title={t(`schoolProfile.moves.${m}.menu`)} subtitle={t(`schoolProfile.moves.${m}.body`)} destructive={m !== 'active'} onPress={pick(() => setMove(m))} />
          ))}
          {canDelete && <ListRow title={t('schoolPages.overview.careful.delete')} subtitle={t('schoolProfile.delete.removed')} destructive onPress={pick(() => setDeleting(true))} />}
        </GroupedList>
      </Sheet>
      {move && (
        <StatusDialog
          move={move}
          name={school.name}
          busy={moveMutation.isPending}
          onClose={() => setMove(null)}
          onConfirm={() => moveMutation.mutate(move, { onSuccess: () => setMove(null) })}
        />
      )}
      {deleting && <DeleteDialog effect="removed" name={school.name} busy={deleteMutation.isPending} onClose={() => setDeleting(false)} onConfirm={() => deleteMutation.mutate()} />}
    </>
  )
}

export function PhoneSchoolOverview() {
  const page = useSchoolPage()
  return (
    <PhoneSchoolPageFrame page={page} title={(school) => school.name} frame={(school) => ({ leading: <SchoolMonogram name={school.name} size="lg" /> })}>
      {(school, schoolId) => (
        <>
          <Identity school={school} />
          <Counts school={school} isAdmin={page.isAdmin} />
          {school.status === 'setup' ? <GetItReady schoolId={schoolId} name={school.name} isAdmin={page.isAdmin} /> : <ThisYear school={school} schoolId={schoolId} />}
          <Areas school={school} schoolId={schoolId} isAdmin={page.isAdmin} />
          {page.isAdmin && <PauseOrClose school={school} schoolId={schoolId} />}
        </>
      )}
    </PhoneSchoolPageFrame>
  )
}
