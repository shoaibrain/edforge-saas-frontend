/**
 * Organization (/settings/organization): every school, grouped by its local
 * education agency in the tenant's words (org-labels.ts, N1), with the
 * education authority and groups in the rail. Organization admins only (N2):
 * only they change the authority, districts and groups (rule 5).
 *
 * No "schools without a district" warning: no report reads that link (P-004).
 * No school-year column: there is no per-school summary, so it would take a
 * call per row (BA15).
 */

import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronRight, Plus, Search, ShieldUser, UserCheck } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, Input, InlineAlert, Modal, ModalFooter, StatusBadge } from '@edforge/ui'
import type { School } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { useShell } from '@/lib/shell-context'
import { useIsPabson } from '@/lib/settings/archetype'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { monogramOf } from '@/lib/shell-people'
import { groupSchools, type SchoolGroup as Group } from '@/lib/settings/organization'
import { edOrgKeys, useOrganizationHierarchy, useStateEducationAgency } from '@/hooks/useEducationOrgs'
import { deleteLocalEducationAgency } from '@/services/education-org.service'
import type { SchoolRecord } from '@/services/tenant.service'
import { SEASetupForm } from '@/components/settings/SEASetupForm'
import { LEAForm } from '@/components/settings/LEAForm'
import { OrgGroupsList } from '@/components/settings/OrgGroupsList'
import { QuickSchoolReassign } from '@/components/settings/QuickSchoolReassign'
import { SettingsCard, SettingsFrame, SettingsLine, SettingsSkeleton, SettingsSplit } from '@/components/settings/SettingsShared'

const STATUS_TONE: Record<string, 'success' | 'info' | 'warning' | 'neutral'> = {
  active: 'success',
  setup: 'info',
  suspended: 'warning',
  inactive: 'neutral',
  closed: 'neutral',
}

function DeleteDistrictDialog({ group, onClose, labels }: { group: Group | null; onClose: () => void; labels: Record<string, string> }) {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  const close = () => {
    setTyped('')
    onClose()
  }
  const remove = useMutation({
    mutationFn: (id: string) => deleteLocalEducationAgency(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.hierarchy() })
      void queryClient.invalidateQueries({ queryKey: edOrgKeys.leas() })
      toast.success(t('organization.page.deleted', { name: group?.name }))
      close()
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })
  if (!group?.id) return null
  const linked = group.schools.length
  const mustType = linked > 0
  return (
    <Modal
      open
      onClose={close}
      title={t('organization.page.deleteTitle', { name: group.name })}
      description={linked > 0 ? t('organization.page.deleteLinked', { count: linked, local: t(labels.local) }) : t('organization.page.deleteEmpty')}
      size="sm"
    >
      {mustType && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span>{t('organization.page.typeName', { name: group.name })}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </label>
      )}
      <ModalFooter>
        <Button variant="outline" onClick={close} disabled={remove.isPending}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" isLoading={remove.isPending} disabled={mustType && typed !== group.name} onClick={() => remove.mutate(group.id!)}>
          {t('common.delete')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

export default function OrganizationSettingsPage() {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const isPabson = useIsPabson()
  const labels = orgLabelKeys(isPabson)
  const { tenantName, availableSchools } = useShell()
  const hierarchy = useOrganizationHierarchy(isAdmin)
  const sea = useStateEducationAgency(isAdmin)
  const [query, setQuery] = useState('')
  const [seaOpen, setSeaOpen] = useState(false)
  const [lea, setLea] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null)
  const [deleting, setDeleting] = useState<Group | null>(null)
  const [moving, setMoving] = useState<{ schoolId: string; schoolName: string; leaId: string | null; leaName: string | null } | null>(null)

  const schoolById = useMemo(() => new Map<string, School>(availableSchools.map((s) => [s.id, s])), [availableSchools])
  const { groups, districtNotReturned } = useMemo(() => groupSchools(hierarchy.data, availableSchools as SchoolRecord[]), [hierarchy.data, availableSchools])
  const needle = query.trim().toLowerCase()
  const shown = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          schools: needle
            ? g.schools.filter((s) => s.name.toLowerCase().includes(needle) || schoolById.get(s.id)?.code?.toLowerCase().includes(needle) || g.name.toLowerCase().includes(needle))
            : g.schools,
        }))
        .filter((g) => !needle || g.schools.length > 0),
    [groups, needle, schoolById],
  )
  const schoolTotal = groups.reduce((n, g) => n + g.schools.length, 0)
  const localTotal = groups.filter((g) => g.id && g.active).length

  if (!isAdmin) {
    return (
      <SettingsFrame title={t('organization.page.title')}>
        <InlineAlert variant="info">{t('organization.page.adminsOnly')}</InlineAlert>
      </SettingsFrame>
    )
  }
  if (hierarchy.isLoading) return <SettingsSkeleton rows={5} className="mx-auto max-w-6xl px-7 py-6" />

  return (
    <SettingsFrame title={t('organization.page.title')}>
      <div className="flex min-h-10 flex-wrap items-center gap-2.5 text-sm text-[rgb(var(--text-secondary))]">
        <span>
          <b className="font-semibold text-[rgb(var(--text-primary))]">{tenantName}</b>
          {' · '}
          {t('organization.page.summary', {
            count: schoolTotal,
            locals: localTotal,
            localPlural: localTotal === 1 ? t(labels.local).toLowerCase() : t(labels.localPlural),
          })}
        </span>
        <span className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => setLea({ mode: 'create' })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t(labels.addLocal)}
          </Button>
          <Link
            to="/settings/organization/schools/new"
            search={{ leaId: undefined }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))] no-underline hover:bg-[rgb(var(--action-primary-bg-hover))]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('organization.page.newSchool')}
          </Link>
        </span>
      </div>

      <SettingsSplit
        rail={
          <>
            <SettingsCard as="aside" title={t('root.orgPeople.title')} description={t('root.orgPeople.lead')} bodyClassName="p-0 gap-0">
              {[
                { to: '/settings/access', icon: UserCheck, label: tNav('sidebar.users-access') },
                { to: '/settings/roles', icon: ShieldUser, label: tNav('sidebar.rbac-security') },
              ].map(({ to, icon: Icon, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="flex min-h-11 items-center gap-3 border-t border-[rgb(var(--border-primary)/0.15)] px-4 text-sm text-[rgb(var(--text-primary))] no-underline first:border-t-0 hover:bg-[rgb(var(--background-primary))]"
                >
                  <Icon className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-secondary))]" aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  <ChevronRight className="h-4 w-4 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
                </Link>
              ))}
            </SettingsCard>
            <SettingsCard
              as="aside"
              title={t(labels.authority)}
              description={t('organization.page.authoritySub')}
              actions={
                <Button variant="ghost" size="sm" onClick={() => setSeaOpen(true)}>
                  {sea.data ? t('common.edit') : t('organization.page.setUp')}
                </Button>
              }
            >
              {sea.data ? (
                <div className="flex flex-col gap-2">
                  <SettingsLine label={t('organization.page.name')}>{sea.data.nameOfInstitution}</SettingsLine>
                  {sea.data.stateEducationAgencyId != null && <SettingsLine label={t('organization.page.reportingId')}>{String(sea.data.stateEducationAgencyId)}</SettingsLine>}
                  {sea.data.webSite && <SettingsLine label={t('organization.page.website')}>{sea.data.webSite}</SettingsLine>}
                </div>
              ) : (
                <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('organization.page.noAuthority')}</p>
              )}
            </SettingsCard>
            <SettingsCard as="aside" title={t(labels.groupPlural)} description={t('organization.page.groupsSub')}>
              <OrgGroupsList labels={labels} enabled={isAdmin} />
            </SettingsCard>
          </>
        }
      >
        <label className="flex h-10 w-full max-w-sm items-center gap-2 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-3 text-[rgb(var(--text-tertiary))]">
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">{t('organization.page.find')}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('organization.page.findPlaceholder', { local: t(labels.local).toLowerCase() })}
            className="flex-1 border-0 bg-transparent text-sm text-[rgb(var(--text-primary))] outline-none"
          />
        </label>

        {hierarchy.isError ? (
          // The schools still list (from GET /schools); only the district names are missing.
          <InlineAlert variant="warning">{t('organization.page.districtsUnavailable', { local: t(labels.local).toLowerCase(), none: t(labels.noLocal), reason: serverErrorMessage(hierarchy.error, t) })}</InlineAlert>
        ) : (
          districtNotReturned > 0 && (
            <InlineAlert variant="info">
              {t('organization.page.districtNotReturned', { count: districtNotReturned, local: t(labels.local).toLowerCase(), none: t(labels.noLocal) })}
            </InlineAlert>
          )
        )}
        {shown.length === 0 ? (
          <SettingsCard title={needle ? t('organization.page.noMatch') : t('organization.page.empty')} description={needle ? undefined : t('organization.page.emptySub')} />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                  <th scope="col" className="px-3.5 py-3">{t('organization.page.school')}</th>
                  <th scope="col" className="px-3.5 py-3">{t('organization.page.code')}</th>
                  <th scope="col" className="px-3.5 py-3">{t('organization.page.status')}</th>
                  <th scope="col" className="px-3.5 py-3"><span className="sr-only">{t('organization.page.actions')}</span></th>
                </tr>
              </thead>
              {shown.map((g) => (
                <tbody key={g.id ?? 'none'}>
                  <tr className="bg-[rgb(var(--background-primary))]">
                    <th scope="rowgroup" colSpan={3} className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2 text-left font-normal text-[rgb(var(--text-secondary))]">
                      <b className="font-semibold text-[rgb(var(--text-primary))]">{g.id ? g.name : t(labels.noLocal)}</b>
                      {' · '}
                      {t('organization.page.schools', { count: g.schools.length })}
                      {!g.active && (
                        <>
                          {' '}
                          <StatusBadge tone="neutral">{t('organization.page.statuses.inactive')}</StatusBadge>
                        </>
                      )}
                    </th>
                    <td className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2 text-right">
                      {g.id && g.active && (
                        <span className="inline-flex gap-3 text-sm">
                          <button
                            type="button"
                            className="font-semibold text-[rgb(var(--tint-ink))]"
                            aria-label={t('organization.page.editNamed', { name: g.name })}
                            onClick={() => setLea({ mode: 'edit', id: g.id! })}
                          >
                            {t('common.edit')}
                          </button>
                          <button
                            type="button"
                            className="font-semibold text-[rgb(var(--state-danger-fg))]"
                            aria-label={t('organization.page.deleteNamed', { name: g.name })}
                            onClick={() => setDeleting(groups.find((x) => x.id === g.id) ?? g)}
                          >
                            {t('common.delete')}
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                  {g.schools.map((s) => {
                    const school = schoolById.get(s.id)
                    return (
                      <tr key={s.id} className="hover:bg-[rgb(var(--background-primary))]">
                        <td className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2.5">
                          <span className="flex items-center gap-2.5">
                            <span aria-hidden="true" className="grid h-7.5 w-7.5 flex-none place-items-center rounded-lg border border-[rgb(var(--border-primary))] text-xs font-bold text-[rgb(var(--text-secondary))]">
                              {monogramOf(s.name)}
                            </span>
                            <Link to="/settings/organization/schools/$schoolId" params={{ schoolId: s.id }} search={{ tab: undefined }} className="font-semibold text-[rgb(var(--text-primary))] no-underline hover:underline">
                              {s.name}
                            </Link>
                          </span>
                        </td>
                        <td className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2.5 text-[rgb(var(--text-secondary))]">{school?.code ?? '—'}</td>
                        <td className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2.5">
                          {school ? <StatusBadge tone={STATUS_TONE[school.status] ?? 'neutral'}>{t(`organization.page.statuses.${school.status}`)}</StatusBadge> : '—'}
                        </td>
                        <td className="border-t border-[rgb(var(--border-secondary))] px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            className="text-sm font-semibold text-[rgb(var(--tint-ink))]"
                            aria-label={t(g.id ? 'organization.page.moveNamed' : 'organization.page.addToNamed', { name: s.name, local: t(labels.local).toLowerCase() })}
                            onClick={() => setMoving({ schoolId: s.id, schoolName: s.name, leaId: g.id, leaName: g.id ? g.name : null })}
                          >
                            {t(g.id ? 'organization.page.move' : 'organization.page.addTo', { local: t(labels.local).toLowerCase() })}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </SettingsSplit>

      <SEASetupForm
        open={seaOpen}
        onClose={() => setSeaOpen(false)}
        existingSea={sea.data}
        title={t(sea.data ? 'organization.page.authorityForm.edit' : 'organization.page.authorityForm.create', { authority: t(labels.authority).toLowerCase() })}
      />
      {lea && (
        <LEAForm
          open
          onClose={() => setLea(null)}
          mode={lea.mode}
          editId={lea.id}
          defaultSeaId={sea.data?.id}
          title={t(lea.mode === 'edit' ? 'organization.page.localForm.edit' : 'organization.page.localForm.create', { local: t(labels.local).toLowerCase() })}
        />
      )}
      <DeleteDistrictDialog group={deleting} onClose={() => setDeleting(null)} labels={labels} />
      {moving && (
        <QuickSchoolReassign
          open
          onClose={() => setMoving(null)}
          schoolId={moving.schoolId}
          schoolName={moving.schoolName}
          currentLeaId={moving.leaId}
          currentLeaName={moving.leaName}
        />
      )}
    </SettingsFrame>
  )
}
