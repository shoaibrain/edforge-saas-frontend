/**
 * Organization (/settings/organization): every school, grouped by its local
 * education agency in the tenant's words (org-labels.ts, N1), with the
 * education authority and groups in the rail. Organization admins only (N2):
 * only they change the authority, districts and groups (rule 5).
 *
 * No "schools without a district" warning: no report reads that link (P-004).
 * No school-year column: there is no per-school summary, so it would take a
 * call per row (BA15).
 *
 * Phones get the grouped list in `phone/PhoneOrganization` (S1, SH-02).
 */

import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, EmptyState, InlineAlert, useBreakpoint, useTableUrlState, type ListSearch, type MoreMenuItem, type RowGroup } from '@edforge/ui'
import type { School } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { useShell } from '@/lib/shell-context'
import { useIsPabson } from '@/lib/settings/archetype'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { groupSchools, type SchoolGroup as Group } from '@/lib/settings/organization'
import { useOrganizationHierarchy, useStateEducationAgency } from '@/hooks/useEducationOrgs'
import type { SchoolRecord } from '@/services/tenant.service'
import { SEASetupForm } from '@/components/settings/SEASetupForm'
import { LEAForm } from '@/components/settings/LEAForm'
import { OrgGroupsList } from '@/components/settings/OrgGroupsList'
import { ArchivedSchools } from '@/components/settings/ArchivedSchools'
import { QuickSchoolReassign } from '@/components/settings/QuickSchoolReassign'
import { DeleteDistrictDialog } from '@/components/settings/DeleteDistrictDialog'
import { SettingsCard, SettingsFrame, SettingsLine, SettingsSkeleton, SettingsSplit } from '@/components/settings/SettingsShared'
import { ORG_STATUSES, organizationSheet, type OrgRow } from '@/components/settings/organization-spec'
import { PhoneOrganization } from './phone/PhoneOrganization'

export default function OrganizationSettingsPage() {
  const layout = useBreakpoint()
  return layout === 'phone' ? <PhoneOrganization /> : <DesktopOrganization />
}

function DesktopOrganization() {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const isPabson = useIsPabson()
  const labels = orgLabelKeys(isPabson)
  const { tenantName, availableSchools } = useShell()
  const hierarchy = useOrganizationHierarchy(isAdmin)
  const sea = useStateEducationAgency(isAdmin)
  const [seaOpen, setSeaOpen] = useState(false)
  const [lea, setLea] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null)
  const [deleting, setDeleting] = useState<Group | null>(null)
  const [moving, setMoving] = useState<{ schoolId: string; schoolName: string; leaId: string | null; leaName: string | null } | null>(null)

  const schoolById = useMemo(() => new Map<string, School>(availableSchools.map((s) => [s.id, s])), [availableSchools])
  const { groups, districtNotReturned } = useMemo(() => groupSchools(hierarchy.data, availableSchools as SchoolRecord[]), [hierarchy.data, availableSchools])
  const local = t(labels.local).toLowerCase()
  const NO_DISTRICT = 'none'
  const districts = groups.map((g) => ({ value: g.id ?? NO_DISTRICT, label: g.id ? g.name : t(labels.noLocal) }))
  const sheet = organizationSheet({
    t,
    localLabel: t(labels.local),
    districts,
    move: (r) => (
      <button
        type="button"
        className="text-sm font-medium text-tint-ink"
        aria-label={t(r.leaId ? 'organization.page.moveNamed' : 'organization.page.addToNamed', { name: r.name, local })}
        onClick={() => setMoving({ schoolId: r.id, schoolName: r.name, leaId: r.leaId, leaName: r.leaName })}
      >
        {t(r.leaId ? 'organization.page.move' : 'organization.page.addTo', { local })}
      </button>
    ),
  })
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/settings/organization', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const url = useTableUrlState(raw, go, sheet)
  const needle = url.query.q?.trim().toLowerCase() ?? ''
  const district = url.filter('district')
  const chosen = district ? groups.find((g) => (g.id ?? NO_DISTRICT) === district) : undefined
  const districtMenu: MoreMenuItem[] =
    chosen?.id && chosen.active
      ? [
          { label: t('organization.page.editNamed', { name: chosen.name }), icon: <Pencil className="h-4 w-4" aria-hidden="true" />, onSelect: () => setLea({ mode: 'edit', id: chosen.id! }) },
          { label: t('organization.page.deleteNamed', { name: chosen.name }), icon: <Trash2 className="h-4 w-4" aria-hidden="true" />, danger: true, onSelect: () => setDeleting(chosen) },
        ]
      : []
  const { rows, groupHeads, counts } = useMemo(() => {
    const out: OrgRow[] = []
    const heads: RowGroup[] = []
    const tally: Record<string, number> = Object.fromEntries(['', ...ORG_STATUSES].map((k) => [k, 0]))
    for (const g of groups) {
      const all = g.schools.map((s) => ({ id: s.id, name: s.name, school: schoolById.get(s.id), leaId: g.id, leaName: g.id ? g.name : null }))
      for (const r of all) {
        tally[''] += 1
        if (r.school) tally[r.school.status] = (tally[r.school.status] ?? 0) + 1
      }
      const kept = all.filter(
        (r) =>
          (!url.preset || r.school?.status === url.preset) &&
          (!district || (g.id ?? NO_DISTRICT) === district) &&
          (!needle || r.name.toLowerCase().includes(needle) || r.school?.code?.toLowerCase().includes(needle) || g.name.toLowerCase().includes(needle)),
      )
      if (url.narrowed && kept.length === 0) continue
      heads.push({
        at: out.length,
        label: g.id ? g.name : t(labels.noLocal),
        sub: [t('organization.page.schools', { count: g.schools.length }), !g.active && t('organization.page.statuses.inactive')].filter(Boolean).join(' · '),
      })
      out.push(...kept)
    }
    return { rows: out, groupHeads: heads, counts: url.narrowed ? undefined : tally }
  }, [groups, schoolById, url.preset, url.narrowed, needle, district, t, labels.noLocal])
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
          {tenantName && (
            <>
              <b className="font-semibold text-[rgb(var(--text-primary))]">{tenantName}</b>
              {' · '}
            </>
          )}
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
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[rgb(var(--tint))] px-4 text-sm font-semibold text-[rgb(var(--on-tint))] no-underline hover:bg-[rgb(var(--tint-hover))]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('organization.page.newSchool')}
          </Link>
        </span>
      </div>

      <SettingsSplit
        rail={
          <>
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
            <ArchivedSchools tenantId={user?.tenantId} enabled={isAdmin} />
          </>
        }
      >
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
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={counts}
          total={schoolTotal}
          groups={groupHeads}
          more={districtMenu}
          onOpen={(r) => r && void navigate({ to: '/settings/organization/schools/$schoolId', params: { schoolId: r.id }, search: { tab: undefined } })}
          state={rows.length ? null : url.narrowed ? 'filtered' : 'empty'}
          stateView={
            url.narrowed ? (
              <EmptyState
                className="rounded-2xl bg-background-secondary"
                title={t('organization.page.noMatch')}
                action={<Button variant="outline" size="sm" onClick={url.clear}>{t('organization.page.clear')}</Button>}
              />
            ) : (
              <EmptyState className="rounded-2xl bg-background-secondary" title={t('organization.page.empty')} description={t('organization.page.emptySub')} />
            )
          }
          sortOnDevice
        />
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
