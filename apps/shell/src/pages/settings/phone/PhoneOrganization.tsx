/**
 * Organization on a phone (S1, #717 spec §11.2; SH-02, SH-09): no table.
 * - A search bar, "Find a school or {district}".
 * - The education authority and groups first, as two rows, with the
 *   organization summary under them (the tenant name, or the count alone).
 * - One group per district: header "Name · N" with a More menu (Edit,
 *   Delete); schools as rows with their monogram, "School ID …" or "No school
 *   ID yet", and a neutral badge only when the school isn't open. Schools
 *   with no district come next, empty districts last.
 * - New school and Add district sit in the bar's More menu.
 * Moving a school happens on its About page (the municipality row). Same
 * reads as desktop (hierarchy, authority, the shell's schools), plus the
 * groups list the rail already reads.
 */
import { useId, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { EmptyState, GroupedList, InlineAlert, ListRow, MobileCardRow, MobilePageFrame, MoreMenu, SearchBar, Sheet, StatusBadge } from '@edforge/ui'
import type { School } from '@edforge/types'
import { useAuthStore } from '@/stores/auth.store'
import { useShell } from '@/lib/shell-context'
import { useIsPabson } from '@/lib/settings/archetype'
import { orgLabelKeys } from '@/lib/settings/org-labels'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { groupSchools, type SchoolGroup } from '@/lib/settings/organization'
import { SCHOOL_STATUS_TONE } from '@/lib/settings/school-status'
import { useNetworks, useOrganizationHierarchy, useStateEducationAgency } from '@/hooks/useEducationOrgs'
import type { SchoolRecord } from '@/services/tenant.service'
import { SEASetupForm } from '@/components/settings/SEASetupForm'
import { LEAForm } from '@/components/settings/LEAForm'
import { OrgGroupsList } from '@/components/settings/OrgGroupsList'
import { DeleteDistrictDialog } from '@/components/settings/DeleteDistrictDialog'
import { SchoolMonogram, useSettingsBack } from './shared'
import { ArchivedSchools } from '@/components/settings/ArchivedSchools'

function District({
  group,
  schools,
  labels,
  onEdit,
  onDelete,
}: {
  group: SchoolGroup
  schools: Map<string, School>
  labels: Record<string, string>
  onEdit: () => void
  onDelete: () => void
}) {
  const { t, i18n } = useTranslation('settings')
  const navigate = useNavigate()
  const headingId = useId()
  const name = group.id ? group.name : t(labels.noLocal)
  return (
    <section aria-labelledby={headingId} className="flex flex-col">
      <div className="flex min-h-11 items-center gap-2 pe-1">
        <h2 id={headingId} className="ef-hig-section-header m-0 min-w-0 flex-1 px-4 text-xs font-semibold text-[rgb(var(--text-tertiary))]">
          {name} · {localDigits(String(group.schools.length), i18n.language)}
          {!group.active && ` · ${t('organization.page.statuses.inactive')}`}
        </h2>
        {group.id && group.active && (
          <MoreMenu
            label={t('organization.phone.districtMenu', { name })}
            items={[
              { label: t('common.edit'), onSelect: onEdit },
              { label: t('common.delete'), onSelect: onDelete, danger: true },
            ]}
          />
        )}
      </div>
      {group.schools.length > 0 && (
        <GroupedList aria-label={name}>
          {group.schools.map((s) => {
            const school = schools.get(s.id)
            const status = school?.status
            return (
              <MobileCardRow
                key={s.id}
                leading={<SchoolMonogram name={s.name} />}
                title={s.name}
                meta={school?.code ? t('organization.phone.schoolId', { code: localDigits(school.code, i18n.language) }) : t('organization.phone.noSchoolId')}
                trailing={
                  status && status !== 'active' ? (
                    <StatusBadge tone={SCHOOL_STATUS_TONE[status] ?? 'neutral'} size="sm">
                      {t(`organization.page.statuses.${status}`)}
                    </StatusBadge>
                  ) : undefined
                }
                href={`/settings/organization/schools/${s.id}`}
                onPress={() => void navigate({ to: '/settings/organization/schools/$schoolId', params: { schoolId: s.id }, search: { tab: undefined } })}
              />
            )
          })}
        </GroupedList>
      )}
    </section>
  )
}

export function PhoneOrganization() {
  const { t, i18n } = useTranslation('settings')
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const isAdmin = user?.globalRole === 'TenantAdmin'
  const labels = orgLabelKeys(useIsPabson())
  const { tenantName, availableSchools } = useShell()
  const hierarchy = useOrganizationHierarchy(isAdmin)
  const sea = useStateEducationAgency(isAdmin)
  const networks = useNetworks(undefined, isAdmin)
  const back = useSettingsBack()
  const [query, setQuery] = useState('')
  const [seaOpen, setSeaOpen] = useState(false)
  const [groupsOpen, setGroupsOpen] = useState(false)
  const [lea, setLea] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null)
  const [deleting, setDeleting] = useState<SchoolGroup | null>(null)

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
  // "5 schools in 1 district" read wrong while every school sat under No district (Shell deep review).
  const placedTotal = groups.filter((g) => g.id && g.active).reduce((n, g) => n + g.schools.length, 0)
  const local = t(labels.local).toLowerCase()
  const summary =
    schoolTotal > 0 && placedTotal === 0
      ? t('organization.page.summaryNoneIn', { count: schoolTotal, local })
      : t('organization.page.summary', {
          count: schoolTotal,
          locals: localTotal,
          localPlural: localTotal === 1 ? local : t(labels.localPlural),
        })
  const groupCount = networks.data?.items?.length
  const frame = { chrome: 'pushed' as const, hideTabBar: true, back, title: t('organization.page.title'), titleDisplay: 'hidden' as const }

  if (!isAdmin) {
    return (
      <MobilePageFrame {...frame}>
        <InlineAlert variant="info">{t('organization.page.adminsOnly')}</InlineAlert>
      </MobilePageFrame>
    )
  }

  return (
    <MobilePageFrame
      {...frame}
      state={hierarchy.isLoading ? 'loading' : 'ready'}
      trailing={
        <MoreMenu
          label={t('organization.phone.actions')}
          items={[
            { label: t('organization.page.newSchool'), onSelect: () => void navigate({ to: '/settings/organization/schools/new', search: { leaId: undefined } }) },
            { label: t('organization.phone.addLocal', { local: t(labels.addLocal) }), onSelect: () => setLea({ mode: 'create' }) },
          ]}
        />
      }
      accessory={<SearchBar value={query} onChange={setQuery} placeholder={t('organization.phone.find', { local })} debounceMs={0} minChars={1} />}
    >
      <GroupedList aria-label={t('organization.page.title')} footer={tenantName ? `${tenantName} · ${localDigits(summary, i18n.language)}` : localDigits(summary, i18n.language)}>
        <ListRow title={t(labels.authority)} value={sea.data?.nameOfInstitution ?? (sea.isSuccess ? t('organization.phone.notSetUp') : undefined)} onPress={() => setSeaOpen(true)} />
        <ListRow
          title={t(labels.groupPlural)}
          value={groupCount === undefined ? undefined : groupCount === 0 ? t('organization.phone.noneYet') : localDigits(String(groupCount), i18n.language)}
          onPress={() => setGroupsOpen(true)}
        />
      </GroupedList>

      {hierarchy.isError ? (
        <InlineAlert variant="warning">
          {t('organization.page.districtsUnavailable', { local, none: t(labels.noLocal), reason: serverErrorMessage(hierarchy.error, t) })}
        </InlineAlert>
      ) : (
        districtNotReturned > 0 && (
          <InlineAlert variant="info">{t('organization.page.districtNotReturned', { count: districtNotReturned, local, none: t(labels.noLocal) })}</InlineAlert>
        )
      )}

      {shown.length === 0 ? (
        // The shared empty state, title and line as on the desktop's card (S13-09, audit §10.2), not a bare paragraph.
        <EmptyState size="inline" title={needle ? t('organization.page.noMatch') : t('organization.page.empty')} description={needle ? undefined : t('organization.page.emptySub')} />
      ) : (
        <>
          {shown.map((g) => (
            <District
              key={g.id ?? 'none'}
              group={g}
              schools={schoolById}
              labels={labels}
              onEdit={() => setLea({ mode: 'edit', id: g.id! })}
              onDelete={() => setDeleting(groups.find((x) => x.id === g.id) ?? g)}
            />
          ))}
          <p className="m-0 -mt-3 px-4 text-xs leading-snug text-[rgb(var(--text-tertiary))]">
            {t('organization.phone.foot', { local, localPlural: t(labels.localPlural) })}
          </p>
        </>
      )}

      <ArchivedSchools tenantId={user?.tenantId} enabled={isAdmin} phone />
      <SEASetupForm
        open={seaOpen}
        onClose={() => setSeaOpen(false)}
        existingSea={sea.data}
        title={t(sea.data ? 'organization.page.authorityForm.edit' : 'organization.page.authorityForm.create', { authority: t(labels.authority).toLowerCase() })}
      />
      <Sheet open={groupsOpen} onClose={() => setGroupsOpen(false)} title={t(labels.groupPlural)} description={t('organization.page.groupsSub')} closeOnBack>
        <OrgGroupsList labels={labels} enabled={isAdmin} />
      </Sheet>
      {lea && (
        <LEAForm
          open
          onClose={() => setLea(null)}
          mode={lea.mode}
          editId={lea.id}
          defaultSeaId={sea.data?.id}
          title={t(lea.mode === 'edit' ? 'organization.page.localForm.edit' : 'organization.page.localForm.create', { local })}
        />
      )}
      <DeleteDistrictDialog group={deleting} onClose={() => setDeleting(null)} labels={labels} />
    </MobilePageFrame>
  )
}
