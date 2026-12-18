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
 *
 * Upright, a leader sees board E2 (#756 §6.4, PE-1): "Can't sign in yet"
 * first, then "Signed in · N", the same split as the Sign-in filter. An admin
 * gets an Invite pill on a row with no sign-in (the Give login sheet) and a
 * Remind pill on one invited but not signed in (the invitation sent again).
 * On its side, and for everyone else, the rows stay grouped by job family.
 *
 * 25 rows, then "Show 25 more" under them (#790 S8-03, the kit's phone
 * pager); the page is the URL's `page`, as on desktop, so crossing 768 px
 * keeps it. A section header counts the whole section.
 */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Plus, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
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
  Pager,
  StatusBadge,
  StatusWord,
  cn,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  focusRing,
  useListFilters,
} from '@edforge/ui'
import { OfflineFresh } from '../../components/people-ui/OfflineFresh'
import { StaffAvatar } from '../../components/people-ui/StaffAvatar'
import { useActiveSchoolId } from '../../stores/app.store'
import { usePeopleRoster } from '../../hooks/usePeopleData'
import { useStaffRights } from '../../hooks/useStaffRights'
import { useSendInvitation } from '../../hooks/useStaff'
import { GiveLoginDialog } from '../../components/staff/GiveLoginDialog'
import { resendFailed } from '../../components/staff/resendFailed'
import { JOB_FAMILIES, familyOf, jobKey, type PersonRow, type StaffSearch } from '../../lib/people'
import { STAFF_LEGACY_CLEARED, cantSignIn, staffFilters, staffGroups, staffScope } from '../../lib/people/list-filters'
import { canGiveLogin } from '../../lib/staff-lifecycle'
import { rowBadge } from './badges'
import { usePush } from './push'

const STAFF_PAGE_SIZE = 25

/**
 * The row's pill (board E2: 12 / 600, fully round, the badge's own padding)
 * in a 44px hit area: a button beside the row's link, never inside it.
 */
function RowPill({ label, name, tone, busy, onPress }: { label: string; name: string; tone: 'info' | 'warning'; busy?: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      aria-label={name}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={onPress}
      className={cn('grid min-h-11 min-w-11 place-items-center rounded-full border-0 bg-transparent px-1 disabled:opacity-60', focusRing)}
    >
      <StatusBadge tone={tone} className="py-1 font-semibold">
        {label}
      </StatusBadge>
    </button>
  )
}

export function PhoneStaff() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const search = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const portrait = useIsPhonePortrait()
  const isAdmin = useIsTenantAdmin()
  const { canAddStaff } = useStaffRights(schoolId)
  const isLead = useIsSchoolLead(schoolId)
  const { rows: all, counts, ready, error, refetch, asOf } = usePeopleRoster(schoolId, { leave: true, classrooms: true })
  const remind = useSendInvitation()
  const [inviting, setInviting] = useState<PersonRow | null>(null)
  const n = (v: number) => localDigits(v, i18n.language)

  const set = (patch: Partial<StaffSearch>) =>
    void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, sel: undefined, page: undefined, ...patch }), replace: true })
  // On staff, and who left with a sign-in still on only while a lead's chip says so; a search looks through everyone.
  const value = useMemo(() => staffFilters(search, decodeFilters(search.filters)), [search])
  const scoped = useMemo(() => staffScope(all, search.q, value, isLead), [all, search.q, value, isLead])
  const filterGroups = useMemo(() => staffGroups(t, scoped, isLead, all), [t, scoped, isLead, all])
  const filters = useListFilters(filterGroups, value, (next) => set({ ...STAFF_LEGACY_CLEARED, filters: encodeFilters(next) }))
  const rows = filters.filter(scoped)
  // An older link's `chip` (On leave, Suspended, Left…) has no option here: drop it from the address, which then says what the list shows.
  const legacyChip = search.chip
  useEffect(() => {
    if (legacyChip) void navigate({ to: '/staff', search: (prev: Record<string, unknown>) => ({ ...prev, chip: undefined }), replace: true })
  }, [legacyChip, navigate])
  const listName = t('phoneLists.staff.list')
  // Board E2: a leader, upright, sees who can't sign in first, the split the Sign-in filter makes.
  // Where no row's sign-in is known, the rows stay grouped by job family.
  const bySignIn = portrait && isLead && scoped.some((r) => r.login !== 'unknown')
  const groups: Array<{ key: string; header: string; rows: PersonRow[] }> = bySignIn
    ? [
        { key: 'cant', rows: rows.filter(cantSignIn), header: t('phoneLists.staff.cantSignIn') },
        { key: 'signed', rows: rows.filter((r) => r.login === 'active'), header: '' },
        { key: 'unknown', rows: rows.filter((r) => r.login === 'unknown'), header: '' },
      ]
        .filter((g) => g.rows.length > 0)
        .map((g) => (g.key === 'cant' ? g : { ...g, header: t(`staffList.phone.${g.key}Header`, { n: n(g.rows.length) }) }))
    : JOB_FAMILIES.map((f) => ({ key: f.family, rows: rows.filter((r) => familyOf(r.staff.role) === f.family) }))
        .filter((g) => g.rows.length > 0)
        .map((g) => ({ ...g, header: t('staffList.phone.familyHeader', { family: t(`staffList.phone.family.${g.key}`), n: n(g.rows.length) }) }))

  // The first `page` × 25 rows in the order shown, section by section.
  const limit = (search.page ?? 1) * STAFF_PAGE_SIZE
  let room = limit
  const paged = groups
    .map((g) => {
      const part = g.rows.slice(0, Math.max(0, room))
      room -= part.length
      return { ...g, rows: part }
    })
    .filter((g) => g.rows.length > 0)
  const shownCount = Math.min(limit, rows.length)

  const sendAgain = (row: PersonRow, userId: string) =>
    remind.mutate(userId, {
      onSuccess: () => void toast.success(t('staffLook.sent', { name: row.name })),
      onError: (err) => resendFailed(err, { t, openAccess: () => void navigate({ to: '/staff/$staffId', params: { staffId: row.id }, search: { tab: 'access' } }) }),
    })
  /** Invite (no sign-in, and the server would give one) or Remind (invited, not signed in); admins only. */
  const pillOf = (r: PersonRow) => {
    if (!bySignIn || !isAdmin || !r.onStaff) return undefined
    if (r.login === 'none' && canGiveLogin(r.staff))
      return <RowPill label={t('staffList.phone.invite')} name={t('staffList.phone.inviteName', { name: r.name })} tone="info" onPress={() => setInviting(r)} />
    const userId = r.staff.userId
    if (r.login === 'invited' && userId)
      return (
        <RowPill
          label={t('staffList.phone.remind')}
          name={t('staffList.phone.remindName', { name: r.name })}
          tone="warning"
          busy={remind.isPending && remind.variables === userId}
          onPress={() => sendAgain(r, userId)}
        />
      )
    return undefined
  }

  if (!schoolId) return null
  const state = error ? 'error' : !ready ? 'loading' : 'ready'
  const listState = rows.length === 0 ? 'empty' : 'ready'
  const summary = ready ? t('staffList.phone.summary', { n: n(counts.onStaff), working: n(counts.working) }) : undefined
  // Board E2 has no summary line; the sections say it.
  return (
    <MobilePageFrame
      title={t('staffList.title')}
      chrome={portrait ? 'root' : 'pushed'}
      subtitle={portrait ? undefined : summary}
      back={{ label: t('peopleOverview.title'), ...push({ to: '/', search: {} }) }}
      // Upright, Add sits at the top bar's end (kit `.pact`); on its side the screen is pushed and keeps the + here.
      barActions={canAddStaff ? [{ label: t('staffList.add'), short: t('staffList.phone.add'), kind: 'filled', icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : undefined}
      trailing={
        canAddStaff ? (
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
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
      state={state}
      onRetry={refetch}
      errorTitle={t('staffList.error')}
    >
      <OfflineFresh asOf={asOf} className="m-0 px-4" />
      {portrait && !bySignIn && summary && <p className="m-0 -mb-3 px-4 text-sm text-[rgb(var(--text-secondary))]">{summary}</p>}

      {listState === 'empty' && (filters.on || !!search.q) ? (
        <ListFilterEmpty listName={listName} onClear={() => set({ ...STAFF_LEGACY_CLEARED, q: undefined, filters: undefined })} />
      ) : listState === 'empty' ? (
        <MobileCardList items={[]} getKey={() => ''} renderRow={() => <MobileCardRow title="" />} state="empty" empty={{ title: t('staffList.empty.none') }} />
      ) : (
        paged.map((g) => (
          <GroupedList key={g.key} header={g.header}>
            {g.rows.map((r) => {
              const pill = pillOf(r)
              // In the sign-in sections the header says who can't sign in; the pill, when there is one, is the row's one thing.
              const badge = pill ? undefined : rowBadge(r, isLead && !bySignIn)
              return (
                <MobileCardRow
                  key={r.id}
                  leading={<StaffAvatar decorative name={r.name} size="md" staffId={r.id} photoUrl={r.staff.photoUrl} />}
                  title={r.name}
                  meta={[t(jobKey(r.staff.role), { defaultValue: r.staff.role }), r.staff.title].filter(Boolean).join(' · ')}
                  trailing={badge ? <StatusWord tone={badge.tone} label={t(badge.key)} /> : undefined}
                  action={pill}
                  {...push({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} })}
                />
              )
            })}
          </GroupedList>
        ))
      )}

      {listState === 'ready' && rows.length > STAFF_PAGE_SIZE && (
        <Pager
          variant="more"
          className="px-4"
          page={search.page ?? 1}
          pages={Math.ceil(rows.length / STAFF_PAGE_SIZE)}
          from={1}
          to={shownCount}
          total={rows.length}
          size={STAFF_PAGE_SIZE}
          onPage={(page) => set({ page })}
        />
      )}

      {inviting && <GiveLoginDialog staff={inviting.staff} row={inviting} onClose={() => setInviting(null)} />}

      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(staffScope(all, search.q, draft, isLead), draft).length}
      />
    </MobilePageFrame>
  )
}
