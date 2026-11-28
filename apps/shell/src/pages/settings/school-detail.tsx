/**
 * A school's profile (/settings/organization/schools/$schoolId?tab=…).
 *
 * - Header: monogram, name, school code, status in words, the server's
 *   school-year name; underline tabs. "Change history" is for organization
 *   admins only (rule 22).
 * - Status menu, admins only, offering only the moves the server allows
 *   (rule 9): Setting up → Active; Active → Suspended, Inactive or Closed;
 *   Suspended or Inactive → Active. Closed is final.
 * - Delete says what happens (rule 10): a school still setting up is removed
 *   for good; an active or suspended school becomes inactive; inactive or
 *   closed schools can't be deleted.
 * - Profile rail: while setting up, the checklist from the server's
 *   activation keys, led by "Check money, time and calendar" while the
 *   workspace is unlocked; once active, "This school now" and the Careful card.
 * - The header's school follows this page, and switching school here opens
 *   the new school's page.
 */

import { academicYearLabel, type AcademicYearForLabel } from '@edforge/date-utils'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CheckCircle2, ChevronDown, Circle } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { Button, InlineAlert, Input, Modal, ModalFooter, StatusBadge, Tabs } from '@edforge/ui'
import type { SchoolStatus } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { useAppStore } from '@/stores/app.store'
import { useShell } from '@/lib/shell-context'
import { useIsPabson } from '@/lib/settings/archetype'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { monogramOf } from '@/lib/shell-people'
import { allowedStatusMoves, deleteEffectOf, type DeleteEffect } from '@/lib/settings/school-status'
import { tenantService } from '@/services/tenant.service'
import { edOrgKeys } from '@/hooks/useEducationOrgs'
import { RebuildCalendarCard } from '@/components/settings/RebuildCalendarCard'
import { SettingsCard, SettingsFrame, SettingsLine, SettingsSplit } from '@/components/settings/SettingsShared'
import ConfigurationTab from './tabs/ConfigurationTab'
import AcademicSetupTab from './tabs/AcademicSetupTab'
import AttendancePolicyTab from './tabs/AttendancePolicyTab'
import StructureTab from './tabs/StructureTab'
import GradeLevelsTab from './tabs/GradeLevelsTab'
import AuditLogTab from './tabs/AuditLogTab'

type SchoolTab = 'config' | 'academic-setup' | 'attendance' | 'structure' | 'grade-levels' | 'audit-log'
const TAB_IDS: SchoolTab[] = ['config', 'academic-setup', 'attendance', 'structure', 'grade-levels', 'audit-log']

const STATUS_TONE: Record<SchoolStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  active: 'success',
  setup: 'info',
  suspended: 'warning',
  inactive: 'neutral',
  closed: 'neutral',
}

/** Activation requirement keys the server returns, each with copy here (never the server's label). */
const REQUIREMENT_KEYS = ['academic_year_active', 'current_academic_year', 'grading_periods', 'bell_schedule', 'calendar_generated'] as const

function useSchoolYearName(schoolId: string) {
  const { data } = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })
  const years = (Array.isArray(data) ? data : []) as (AcademicYearForLabel & { status?: string; isCurrent?: boolean })[]
  return { active: years.find((y) => y.status === 'active') ?? null, current: years.find((y) => y.isCurrent) ?? years[0] ?? null }
}

function SetupRail({ schoolId, onActivate, activating, canActivate }: { schoolId: string; onActivate: () => void; activating: boolean; canActivate: boolean }) {
  const { t } = useTranslation('settings')
  const { workspaceIsLocked, workspaceLockKnown } = useShell()
  const { data } = useQuery({
    queryKey: ['activationRequirements', schoolId],
    queryFn: () => tenantService.getActivationRequirements(schoolId),
    enabled: !!schoolId,
    staleTime: 30 * 1000,
  })
  const items = (data?.requirements ?? []).map((r) => ({
    key: r.key,
    label: (REQUIREMENT_KEYS as readonly string[]).includes(r.key) ? t(`schoolProfile.requirements.${r.key}`) : t('schoolProfile.requirements.other'),
    done: r.met,
  }))
  const done = items.filter((i) => i.done).length
  return (
    <SettingsCard as="aside" title={t('schoolProfile.setup.title')} description={t('schoolProfile.setup.sub', { done, total: items.length })}>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm">
        {workspaceLockKnown && !workspaceIsLocked && (
          <li className="flex items-center gap-2.5">
            <Circle className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            <span className="flex-1">{t('schoolProfile.setup.checkWorkspace')}</span>
            <Link to="/settings/workspace" className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]">
              {t('schoolProfile.setup.open')}
            </Link>
          </li>
        )}
        {items.map((item) => (
          <li key={item.key} className={item.done ? 'flex items-center gap-2.5 text-[rgb(var(--text-secondary))]' : 'flex items-center gap-2.5'}>
            {item.done ? (
              <CheckCircle2 className="h-4.5 w-4.5 flex-none text-[rgb(var(--crayon-teal-ink))]" aria-label={t('schoolProfile.setup.done')} />
            ) : (
              <Circle className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" aria-label={t('schoolProfile.setup.todo')} />
            )}
            <span className="flex-1">{item.label}</span>
            {!item.done && (
              <Link to="/settings/organization/schools/$schoolId" params={{ schoolId }} search={{ tab: 'academic-setup' }} className="text-sm font-semibold text-[rgb(var(--crayon-teal-ink))]">
                {t('schoolProfile.setup.open')}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {canActivate ? (
        <Button onClick={onActivate} disabled={!data?.canActivate} isLoading={activating} className="self-start">
          {t('schoolProfile.setup.activate')}
        </Button>
      ) : (
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('schoolProfile.setup.adminOpens')}</p>
      )}
    </SettingsCard>
  )
}

function StatusDialog({ move, onClose, onConfirm, busy, name }: { move: SchoolStatus | null; onClose: () => void; onConfirm: () => void; busy: boolean; name: string }) {
  const { t } = useTranslation('settings')
  if (!move) return null
  return (
    <Modal open onClose={onClose} title={t(`schoolProfile.moves.${move}.title`, { name })} description={t(`schoolProfile.moves.${move}.body`)} size="sm">
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant={move === 'active' ? 'primary' : 'danger'} isLoading={busy} onClick={onConfirm}>
          {t(`schoolProfile.moves.${move}.confirm`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

function DeleteDialog({ effect, name, onClose, onConfirm, busy }: { effect: DeleteEffect; name: string; onClose: () => void; onConfirm: () => void; busy: boolean }) {
  const { t } = useTranslation('settings')
  const [typed, setTyped] = useState('')
  return (
    <Modal open onClose={onClose} title={t('schoolProfile.delete.title', { name })} description={t(`schoolProfile.delete.${effect}`)} size="sm">
      <label className="flex flex-col gap-1.5 text-sm">
        <span>{t('schoolProfile.delete.type', { name })}</span>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </label>
      <ModalFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" isLoading={busy} disabled={typed !== name} onClick={onConfirm}>
          {t(`schoolProfile.delete.confirm_${effect}`)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export default function SchoolDetailPage() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const params = useParams({ strict: false }) as { schoolId?: string }
  const schoolId = params.schoolId ?? ''
  const search = useSearch({ strict: false }) as { tab?: string }
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const tabs = TAB_IDS.filter((id) => id !== 'audit-log' || isAdmin)
  const activeTab: SchoolTab = (tabs as string[]).includes(search.tab ?? '') ? (search.tab as SchoolTab) : 'config'
  const checkPermission = usePermissionCheck()
  const allowed = checkPermission({ action: 'view', resource: 'settings:school', schoolId })
  const isPabson = useIsPabson()
  const { availableSchools, setActiveSchool } = useShell()
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const years = useSchoolYearName(schoolId)

  const [move, setMove] = useState<SchoolStatus | null>(null)
  const [deleting, setDeleting] = useState(false)

  // The header's school follows this page; switching school while here opens that school's page.
  const shownSchool = useRef<string | null>(null)
  useEffect(() => {
    if (!schoolId || !availableSchools.some((s) => s.id === schoolId)) return
    if (shownSchool.current !== schoolId) {
      shownSchool.current = schoolId
      if (activeSchoolId !== schoolId) setActiveSchool(schoolId)
      return
    }
    if (activeSchoolId && activeSchoolId !== schoolId) {
      void navigate({ to: '/settings/organization/schools/$schoolId', params: { schoolId: activeSchoolId }, search: { tab: activeTab } })
    }
  }, [schoolId, activeSchoolId, availableSchools, setActiveSchool, navigate, activeTab])

  const { data: school, isLoading } = useQuery({
    queryKey: ['school', schoolId],
    queryFn: () => tenantService.getSchool(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
    void queryClient.invalidateQueries({ queryKey: ['schools'] })
    void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
  }

  const statusMutation = useMutation({
    mutationFn: (status: SchoolStatus) => tenantService.transitionSchoolStatus(schoolId, status),
    onSuccess: (_, status) => {
      refresh()
      setMove(null)
      toast.success(t(`schoolProfile.moves.${status}.done`))
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })

  const deleteMutation = useMutation({
    mutationFn: () => tenantService.deleteSchool(schoolId),
    onSuccess: () => {
      refresh()
      queryClient.removeQueries({ queryKey: ['school', schoolId] })
      toast.success(t('schoolProfile.delete.done'))
      void navigate({ to: '/settings/organization' })
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })

  if (!user) return null
  if (isLoading) return <div className="mx-auto h-96 max-w-6xl animate-pulse rounded-2xl bg-[rgb(var(--background-secondary))]" aria-busy="true" />
  if (!allowed) {
    return (
      <SettingsFrame title={t('schoolProfile.title')}>
        <InlineAlert variant="info">{t('schoolProfile.noAccess')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (!school) {
    return (
      <SettingsFrame title={t('schoolProfile.title')}>
        <InlineAlert variant="warning">{t('schoolProfile.notFound')}</InlineAlert>
      </SettingsFrame>
    )
  }

  const moves = allowedStatusMoves(school.status)
  const deleteEffect = deleteEffectOf(school.status)
  // The year's name as people say it ("2083"), never a generated slug ("2083-academic-year").
  const activeYear = years.active ? academicYearLabel(years.active, school.calendarSystem) || null : null
  const currentYear = years.current ? academicYearLabel(years.current, school.calendarSystem) || null : null
  const yearLine = activeYear ? t('schoolProfile.yearOpen', { year: activeYear }) : currentYear ? t('schoolProfile.yearNotOpen', { year: currentYear }) : t('schoolProfile.noYear')

  const rail =
    school.status === 'setup' ? (
      <SetupRail schoolId={schoolId} onActivate={() => setMove('active')} activating={statusMutation.isPending} canActivate={isAdmin} />
    ) : (
      <>
        <SettingsCard as="aside" title={t('schoolProfile.now.title')}>
          <div className="flex flex-col gap-2">
            <SettingsLine label={t('schoolProfile.now.year')}>{activeYear ?? currentYear ?? '—'}</SettingsLine>
            <SettingsLine label={t('schoolProfile.now.status')}>{t(`organization.page.statuses.${school.status}`)}</SettingsLine>
          </div>
        </SettingsCard>
      </>
    )

  return (
    <SettingsFrame title={school.name}>
      <div className="flex min-h-10 flex-wrap items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
        <span aria-hidden="true" className="grid h-8.5 w-8.5 place-items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-xs font-bold">
          {monogramOf(school.name)}
        </span>
        <span>
          <b className="text-base font-semibold text-[rgb(var(--text-primary))]">{school.name}</b> · {school.code}
        </span>
        <StatusBadge tone={STATUS_TONE[school.status] ?? 'neutral'}>{t(`organization.page.statuses.${school.status}`)}</StatusBadge>
        <span>{yearLine}</span>
        {isAdmin && (moves.length > 0 || deleteEffect !== 'none') && (
          <Menu as="div" className="relative ml-auto">
            <MenuButton className="inline-flex h-10 items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('schoolProfile.changeStatus')}
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </MenuButton>
            <MenuItems anchor="bottom end" className="z-50 w-64 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1.5 shadow-popover [--anchor-gap:6px] focus:outline-none">
              {moves.map((m) => (
                <MenuItem key={m}>
                  <button type="button" onClick={() => setMove(m)} className="flex w-full rounded-lg px-3 py-2 text-left text-sm data-[focus]:bg-[rgb(var(--background-primary))]">
                    {t(`schoolProfile.moves.${m}.menu`)}
                  </button>
                </MenuItem>
              ))}
              {deleteEffect !== 'none' && (
                <MenuItem>
                  <button
                    type="button"
                    onClick={() => setDeleting(true)}
                    className="flex w-full rounded-lg px-3 py-2 text-left text-sm text-[rgb(var(--state-danger-fg))] data-[focus]:bg-[rgb(var(--background-primary))]"
                  >
                    {t('schoolProfile.delete.menu')}
                  </button>
                </MenuItem>
              )}
            </MenuItems>
          </Menu>
        )}
      </div>

      {school.status === 'setup' && <InlineAlert variant="warning">{t('schoolProfile.settingUpLine', { name: school.name })}</InlineAlert>}

      <Tabs
        aria-label={t('schoolProfile.tabsLabel')}
        value={activeTab}
        onChange={(tab) => void navigate({ to: '/settings/organization/schools/$schoolId', params: { schoolId }, search: { tab }, replace: true })}
        tabs={tabs.map((id) => ({ id, label: t(`schoolProfile.tabs.${id}`) }))}
      />

      {activeTab === 'config' ? (
        <div role="tabpanel" aria-label={t('schoolProfile.tabs.config')}>
          <SettingsSplit rail={rail}>
            <ConfigurationTab schoolId={schoolId} school={school} />
          </SettingsSplit>
        </div>
      ) : (
        <div role="tabpanel" aria-label={t(`schoolProfile.tabs.${activeTab}`)}>
          {activeTab === 'academic-setup' && (
            <div className="flex flex-col gap-4.5">
              <AcademicSetupTab schoolId={schoolId} school={school} />
              {/* The careful action belongs with the year it rebuilds (owner walk). */}
              {isAdmin && school.status === 'active' && <RebuildCalendarCard schoolId={schoolId} isPabson={isPabson} />}
            </div>
          )}
          {activeTab === 'attendance' && <AttendancePolicyTab schoolId={schoolId} school={school} />}
          {activeTab === 'structure' && <StructureTab schoolId={schoolId} />}
          {activeTab === 'grade-levels' && <GradeLevelsTab schoolId={schoolId} school={school} />}
          {activeTab === 'audit-log' && isAdmin && <AuditLogTab schoolId={schoolId} />}
        </div>
      )}

      <StatusDialog move={move} name={school.name} onClose={() => setMove(null)} busy={statusMutation.isPending} onConfirm={() => move && statusMutation.mutate(move)} />
      {deleting && deleteEffect !== 'none' && (
        <DeleteDialog effect={deleteEffect} name={school.name} onClose={() => setDeleting(false)} busy={deleteMutation.isPending} onConfirm={() => deleteMutation.mutate()} />
      )}
    </SettingsFrame>
  )
}
