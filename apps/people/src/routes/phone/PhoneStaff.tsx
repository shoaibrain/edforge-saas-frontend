/**
 * P2 Staff on a phone (/people/staff, #717 plan §4 B1): the people on staff
 * grouped by job family, each row with at most one exception badge. A row
 * pushes the person; `?sel=` quick looks stay on larger screens.
 *
 * It is the one data view (#756 §6.5): a root page upright, the toolbar,
 * Sign-in and Role in the sheet (and Needs for a lead) over the loaded
 * roster, so the count is the rows it then shows; chips; the honest
 * filtered-empty state. The leads' "Needs attention" rows and the Show / Job
 * sheet gave way to it; the People overview's links open as chips.
 */
import { useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import {
  Button,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  RowInitials,
  StatusBadge,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { JOB_FAMILIES, familyOf, filterRoster, jobKey, type StaffSearch } from '../../lib/people'
import { STAFF_LEGACY_CLEARED, staffFilters, staffGroups } from '../../lib/people/list-filters'
import { rowBadge } from './badges'
import { usePush } from './push'

export function PhoneStaff() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const portrait = useIsPhonePortrait()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const { rows: all, counts, ready, error, refetch } = usePeopleRoster(schoolId)
  const n = (v: number) => localDigits(v, i18n.language)

  // On staff; a search looks through everyone, as on desktop.
  const scoped = useMemo(() => filterRoster(all, search.q ? { text: search.q, sort: 'name' } : { chip: 'staff', sort: 'name' }), [all, search.q])
  const set = (patch: Partial<StaffSearch>) =>
    void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, sel: undefined, shown: undefined, ...patch }), replace: true })
  const filterGroups = useMemo(() => staffGroups(t, scoped, isLead), [t, scoped, isLead])
  const value = useMemo(() => staffFilters(search, decodeFilters(search.filters)), [search])
  const filters = useListFilters(filterGroups, value, (next) => set({ ...STAFF_LEGACY_CLEARED, filters: encodeFilters(next) }))
  const rows = filters.filter(scoped)
  const groups = JOB_FAMILIES.map((f) => ({ family: f.family, rows: rows.filter((r) => familyOf(r.staff.role) === f.family) })).filter((g) => g.rows.length > 0)
  const listName = t('phoneLists.staff.list')

  if (!schoolId) return null
  const state = error ? 'error' : !ready ? 'loading' : 'ready'
  const listState = rows.length === 0 ? 'empty' : 'ready'
  const summary = ready ? t('staffList.phone.summary', { n: n(counts.onStaff), working: n(counts.working) }) : undefined
  return (
    <MobilePageFrame
      title={t('staffList.title')}
      chrome={portrait ? 'root' : 'pushed'}
      subtitle={portrait ? undefined : summary}
      back={{ label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }}
      trailing={
        isAdmin ? (
          <Button variant="ghost" size="icon" aria-label={t('staffList.add')} onClick={() => void navigate({ to: '/staff/new' })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <ListToolbar
          listName={listName}
          search={search.q ?? ''}
          onSearch={(q) => set({ q: q || undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
      state={state}
      onRetry={refetch}
      errorTitle={t('staffList.error')}
    >
      {portrait && summary && <p className="m-0 -mb-3 px-4 text-sm text-[rgb(var(--text-secondary))]">{summary}</p>}

      {listState === 'empty' && (filters.on || !!search.q) ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ ...STAFF_LEGACY_CLEARED, q: undefined, filters: undefined })} />
      ) : listState === 'empty' ? (
        <MobileCardList items={[]} getKey={() => ''} renderRow={() => <MobileCardRow title="" />} state="empty" empty={{ title: t('staffList.empty.none') }} />
      ) : (
        groups.map((g) => (
          <GroupedList key={g.family} header={t('staffList.phone.familyHeader', { family: t(`staffList.phone.family.${g.family}`), n: n(g.rows.length) })}>
            {g.rows.map((r) => {
              const badge = rowBadge(r, isLead)
              return (
                <MobileCardRow
                  key={r.id}
                  leading={<RowInitials name={r.name} />}
                  title={r.name}
                  meta={[t(jobKey(r.staff.role), { defaultValue: r.staff.role }), r.staff.title].filter(Boolean).join(' · ')}
                  trailing={badge ? <StatusBadge tone={badge.tone} size="sm">{t(badge.key)}</StatusBadge> : undefined}
                  {...push({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} })}
                />
              )
            })}
          </GroupedList>
        ))
      )}

      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(scoped, draft).length}
      />
    </MobilePageFrame>
  )
}
