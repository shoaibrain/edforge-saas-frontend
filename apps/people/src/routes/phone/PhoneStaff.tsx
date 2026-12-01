/**
 * P2 Staff on a phone (/people/staff, #717 plan §4 B1). Search and one filter
 * sheet (status and job), the leads' "Needs attention" rows, then the staff
 * grouped by job family, each row with at most one exception badge. A row
 * pushes the person; `?sel=` quick looks stay on larger screens.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { Avatar, Button, FilterSheet, GroupedList, ListRow, MobileCardList, MobileCardRow, MobilePageFrame, SearchBar, StatusBadge, type FilterValue } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { CHIPS, FLAGS, JOB_FAMILIES, familyOf, filterRoster, jobKey, type StaffChip, type StaffSearch } from '../../lib/people'
import { rowBadge } from './badges'
import { usePush } from './push'

const FLAG_TEXT = { danger: 'text-[rgb(var(--state-danger-fg))]', warning: 'text-[rgb(var(--state-warning-fg))]' } as const

export function PhoneStaff() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const { rows: all, counts, ready, error, refetch } = usePeopleRoster(schoolId)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const n = (v: number) => localDigits(v, i18n.language)

  const chip: StaffChip = search.chip ?? 'staff'
  const rows = useMemo(
    () => filterRoster(all, { text: search.q, chip, flag: search.flag, job: search.job, sort: 'name' }),
    [all, search.q, chip, search.flag, search.job],
  )
  const groups = useMemo(
    () => JOB_FAMILIES.map((f) => ({ family: f.family, rows: rows.filter((r) => familyOf(r.staff.role) === f.family) })).filter((g) => g.rows.length > 0),
    [rows],
  )
  const set = (patch: Partial<StaffSearch>) =>
    void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, sel: undefined, shown: undefined, ...patch }), replace: true })
  const filterCount = (search.chip ? 1 : 0) + (search.job ? 1 : 0) + (search.flag ? 1 : 0)
  const attention = isLead ? FLAGS.filter((f) => counts.flags[f] > 0).slice(0, 3) : []

  if (!schoolId) return null
  const state = error ? 'error' : !ready ? 'loading' : 'ready'
  const listState = rows.length === 0 ? 'empty' : 'ready'
  return (
    <MobilePageFrame
      title={t('staffList.title')}
      chrome="pushed"
      subtitle={ready ? t('staffList.phone.summary', { n: n(counts.onStaff), working: n(counts.working) }) : undefined}
      back={{ label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }}
      trailing={
        isAdmin ? (
          <Button variant="ghost" size="icon" aria-label={t('staffList.add')} onClick={() => void navigate({ to: '/staff/new' })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <SearchBar
          value={search.q ?? ''}
          onChange={(q) => set({ q: q || undefined, flag: undefined })}
          placeholder={t('staffList.phone.search')}
          minChars={1}
          filterCount={filterCount}
          onOpenFilters={() => setFiltersOpen(true)}
        />
      }
      state={state}
      onRetry={refetch}
      errorTitle={t('staffList.error')}
    >
      {attention.length > 0 && !search.q && !search.flag && (
        <GroupedList header={t('staffList.phone.attention')}>
          {attention.map((f) => (
            <ListRow
              key={f}
              title={t(`staffList.phone.flag.${f}`)}
              value={<span className={`text-base font-semibold ${FLAG_TEXT[f === 'leftlogin' ? 'danger' : 'warning']}`}>{n(counts.flags[f])}</span>}
              onPress={() => set({ flag: f, q: undefined })}
            />
          ))}
        </GroupedList>
      )}

      {search.flag && (
        <ListRow className="rounded-xl bg-[rgb(var(--background-secondary))]" title={t(`staffList.phone.flag.${search.flag}`)} value={t('staffList.phone.clear')} onPress={() => set({ flag: undefined })} accessory="none" />
      )}

      {listState === 'empty' ? (
        <MobileCardList
          items={[]}
          getKey={() => ''}
          renderRow={() => <MobileCardRow title="" />}
          state="empty"
          empty={{
            title: all.length === 0 ? t('staffList.empty.none') : search.q ? t('staffList.empty.searched', { q: search.q }) : t('staffList.empty.filtered'),
            action: filterCount || search.q ? { label: t('staffList.empty.clear'), onPress: () => set({ q: undefined, chip: undefined, job: undefined, flag: undefined }) } : undefined,
          }}
        />
      ) : (
        groups.map((g) => (
          <GroupedList key={g.family} header={t('staffList.phone.familyHeader', { family: t(`staffList.phone.family.${g.family}`), n: n(g.rows.length) })}>
            {g.rows.map((r) => {
              const badge = rowBadge(r, isLead)
              return (
                <MobileCardRow
                  key={r.id}
                  leading={<Avatar name={r.name || '?'} src={avatarUrl('staff', r.id)} size="md" className="ring-0" />}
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
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        sections={[
          { id: 'chip', label: t('staffList.phone.show'), type: 'single', options: CHIPS.map((c) => ({ value: c, label: t(`chips.${c}`), count: counts.chips[c] })) },
          { id: 'job', label: t('staffList.toolbar.role'), type: 'single', options: [{ value: '', label: t('staffList.toolbar.anyRole') }, ...JOB_FAMILIES.flatMap((f) => f.jobs).map((j) => ({ value: j, label: t(jobKey(j)) }))] },
        ]}
        value={{ chip, job: search.job ?? '' }}
        resetValue={{ chip: 'staff', job: '' }}
        onApply={(v: FilterValue) => set({ chip: v.chip && v.chip !== 'staff' ? (v.chip as StaffChip) : undefined, job: (v.job as string) || undefined, flag: undefined })}
      />
    </MobilePageFrame>
  )
}
