/**
 * The school's profile on a phone (G3, #717 plan §4 A1; SH-11; S2-13, D1,
 * L-24): settings, not a dashboard.
 * - Identity: a 56px monogram beside the full name (wraps, never cut), and a
 *   status dot and word · place · code.
 * - A school setting up shows "Get it ready".
 * - About the school: its settings as rows. Set up in Academics: the school
 *   year (for people who may change the schedule), grades and rooms.
 * - "Pause or close this school".
 * No counts and no year meter: they live on their own pages, so the page reads
 * only the school, its configuration and (while setting up) its steps.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Circle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { localDigits } from '@edforge/date-utils'
import { Button, GroupedList, ListRow, Sheet } from '@edforge/ui'
import type { SchoolStatus } from '@edforge/types'
import { DeleteDialog, StatusDialog, statusChoices, useDeleteSchool, useSchoolStatusMove } from '@/components/settings/school/SchoolStatusActions'
import { inSetupOrder } from '@/lib/settings/activation-order'
import { useCachedYearLabel } from '@/lib/settings/cached-year'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'
import { tenantService, type SchoolRecord } from '@/services/tenant.service'
import { yearSetupHref, yearSetupLink } from '@/pages/academics-setup/year/search'
import { useSchoolPage } from '../school/useSchoolPage'
import { PhoneSchoolPageFrame, SchoolMonogram } from './shared'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'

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
  const { t: tNav } = useTranslation('nav')
  const language = useLanguage()
  const navigate = useNavigate()
  const canSetUp = usePermission('edit', 'scheduling', schoolId)
  const canSeeBranding = usePermission('view', 'branding', schoolId)
  const year = useCachedYearLabel(school, schoolId, language)
  const config = useQuery({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    staleTime: SCHOOL_READ_STALE_MS,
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
  const academics = tNav('academics')
  return (
    <>
      <GroupedList header={t('schoolPages.overview.areas.about')}>
        <ListRow
          title={t('schoolPages.overview.areas.aboutSub')}
          value={missing ? <span className="font-medium text-[rgb(var(--state-warning-fg))]">{t(`schoolPages.phone.${missing}`)}</span> : undefined}
          href="/settings/school/about"
          onPress={go('/settings/school/about')}
        />
        <ListRow
          title={t('schoolPages.overview.areas.attendance')}
          subtitle={t('schoolPages.overview.areas.attendanceSub')}
          value={policy ? t(`schoolPages.overview.policy.${policy}`, { defaultValue: t('schoolPages.overview.chip.set') }) : undefined}
          href="/settings/school/attendance"
          onPress={go('/settings/school/attendance')}
        />
        {canSeeBranding && (
          <ListRow title={t('schoolPages.overview.areas.branding')} subtitle={t('schoolPages.overview.areas.brandingSub')} href="/settings/branding" onPress={go('/settings/branding')} />
        )}
        {isAdmin && (
          <ListRow
            title={t('schoolPages.overview.areas.history')}
            subtitle={t('schoolPages.overview.areas.historySub')}
            href={`/settings/audit?school=${schoolId}`}
            onPress={go('/settings/audit', { school: schoolId })}
          />
        )}
      </GroupedList>
      <GroupedList header={t('schoolPages.overview.setUp.title')}>
        {canSetUp && (
          <ListRow
            title={t('schoolPages.overview.setUp.year')}
            subtitle={year ? t('schoolPages.overview.setUp.yearOpen', { year }) : t('schoolPages.overview.setUp.yearSub')}
            value={academics}
            href={yearSetupHref()}
            onPress={() => void navigate(yearSetupLink())}
          />
        )}
        <ListRow
          title={t('schoolPages.overview.areas.grades')}
          subtitle={grades ? t('schoolPages.overview.chip.grades', { count: grades, n: localDigits(String(grades), language) }) : t('schoolPages.overview.chip.notSet')}
          value={academics}
          href="/academics/setup/grades"
          onPress={go('/academics/setup/grades')}
        />
        <ListRow title={t('schoolPages.overview.areas.rooms')} subtitle={t('schoolPages.overview.areas.roomsSub')} value={academics} href="/academics/setup/rooms" onPress={go('/academics/setup/rooms')} />
      </GroupedList>
    </>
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
          {school.status === 'setup' && <GetItReady schoolId={schoolId} name={school.name} isAdmin={page.isAdmin} />}
          <Areas school={school} schoolId={schoolId} isAdmin={page.isAdmin} />
          {page.isAdmin && <PauseOrClose school={school} schoolId={schoolId} />}
        </>
      )}
    </PhoneSchoolPageFrame>
  )
}
