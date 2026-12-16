/**
 * Users & Access (/settings/organization/access): a pulse band of account totals, the
 * filters (sent to `GET /users` and kept in the URL), then the people as a
 * list (the Users & access ListSpec) or as cards, one server page at a time:
 * 25 rows by default (25 / 50 / 100, `size` in the URL), Previous and Next by
 * the server's cursor (S8-09), with Resend or New invite on rows still waiting
 * to sign in, and "More actions" (Change role, Disable or Enable, Delete for
 * an account that never signed in). A row or card opens the person's drawer
 * (`?person=<id>`); Invite a person creates an account and opens its drawer.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { Download, LayoutGrid, List, Search, ShieldX, UserCog, UserPlus, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { abacSchoolRoleSchema, type AbacSchoolRole, type AccountStatus } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import { personPicture } from '@edforge/ui/avatar'
import {
  Avatar,
  Button,
  CursorPager,
  EmptyState,
  IconButton,
  InlineAlert,
  MobilePageFrame,
  PageHeader,
  PageShell,
  ListToolbar,
  PillSelect,
  SegmentedControl,
  SelectionContextBar,
  SERVER_SEARCH_DEBOUNCE_MS,
  Tabs,
  normalizeServerSearch,
  useIsPhone,
  usePagerLabels,
  type MobilePageBack,
  type SelectionAction,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import type { GlobalRole } from '@edforge/types'
import { BulkChangeRoleDialog, BulkDisableDialog } from '@/components/users-access/BulkAccessDialogs'
import { InvitePersonDialog } from '@/components/users-access/InvitePersonDialog'
import { PeopleCards, PeopleList } from '@/components/users-access/PeopleViews'
import { accessListSpec } from '@/components/users-access/access-spec'
import { PersonActions } from '@/components/users-access/PersonParts'
import { PersonDrawer } from '@/components/users-access/PersonDrawer'
import { AccessPulse } from '@/components/users-access/AccessPulse'
import { ChangeRoleModal, DeleteAccountDialog, DisableAccountDialog } from '@/components/users-access/UserAccountDialogs'
import { useEnableAccount, useRefusalToast } from '@/components/users-access/useAccountWrites'
import { useAccountCensus, usePresenceSummary, useSendInvitation, useUsersPage } from '@/hooks/useUsers'
import { RolesContent } from '@/pages/people/roles'
import { AuditTrailContent } from '@/pages/settings/audit'
import { useShell } from '@/lib/shell-context'
import {
  ACCESS_PAGE_SIZE,
  ACCESS_PAGE_SIZES,
  ACCOUNT_STATUSES,
  GLOBAL_ROLES,
  USER_SEARCH_MAX_LENGTH,
  hasFilters,
  isLastActiveAdmin,
  isFilterRefusal,
  knownSchool,
  pageParamsOf,
  personName,
  roleChipText,
  roleChips,
  type AccessSearch,
  type AccessTab,
  type RowAction,
  type Translate,
} from '@/lib/users-access'
import type { UserListItem, UserResponseDto } from '@/services/users.service'
import { useAuthStore } from '@/stores/auth.store'
import { useSetupBack } from '@/pages/settings/phone/shared'

export default function PeopleSettingsPage() {
  const { t: translate, i18n } = useTranslation('settings')
  const t: Translate = useCallback((key, values) => translate(key, values), [translate])
  const language = i18n.language ?? 'en'
  const user = useAuthStore((s) => s.user)
  const { availableSchools, tenantName } = useShell()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AccessSearch
  const isTenantAdmin = user?.globalRole === 'TenantAdmin'
  const activeTab: AccessTab = isTenantAdmin ? (search.tab ?? 'people') : 'activity'
  // Settings › Organization (S2-14): the phone's back is "‹ Settings".
  const back = useSetupBack(t('root.back'), '/settings')
  // A phone opens on cards; a saved choice on either layout wins (S13-13, #954).
  const phoneLayout = useIsPhone()
  const defaultView = phoneLayout ? 'cards' : 'list'
  const view = search.view ?? defaultView

  // GET /users answers only a TenantAdmin

  const setSearch = useCallback(
    (patch: Partial<AccessSearch>) =>
      void navigate({ to: '/settings/organization/access', search: ((prev: AccessSearch) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  const [text, setText] = useState(search.q ?? '')
  const committed = useRef(search.q)
  useEffect(() => {
    if (search.q === committed.current) return
    committed.current = search.q
    setText(search.q ?? '')
  }, [search.q])
  useEffect(() => {
    const term = normalizeServerSearch(text)
    if (term === committed.current) return
    const timer = setTimeout(() => {
      committed.current = term
      setSearch({ q: term })
    }, SERVER_SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [text, setSearch])

  const schools = useMemo(() => [...availableSchools].sort((a, b) => a.name.localeCompare(b.name)), [availableSchools])
  const school = knownSchool(search.school, schools)
  useEffect(() => {
    if (search.school && !school) setSearch({ school: undefined })
  }, [search.school, school, setSearch])

  // One server page at a time (S8-09): the cursors of the pages before this one; a new filter or size starts again.
  const size = search.size ?? ACCESS_PAGE_SIZE
  const scope = JSON.stringify([search.q, search.account, search.role, search.schoolRole, school, size])
  const [paging, setPaging] = useState<{ scope: string; cursors: (string | undefined)[] }>({ scope, cursors: [undefined] })
  const cursors = paging.scope === scope ? paging.cursors : [undefined]
  const cursor = cursors[cursors.length - 1]
  const params = useMemo(
    () => pageParamsOf({ q: search.q, account: search.account, role: search.role, schoolRole: search.schoolRole, school }, size, cursor),
    [search.q, search.account, search.role, search.schoolRole, school, size, cursor],
  )
  const list = useUsersPage(params, isTenantAdmin && activeTab === 'people')
  const census = useAccountCensus(isTenantAdmin && activeTab === 'people')
  const presence = usePresenceSummary(isTenantAdmin && activeTab === 'people')
  const pagerLabels = usePagerLabels()
  // The server filters by school role; the rows are checked here too, so a server that ignores the filter cannot show everyone under a role chip (#1194).
  const users = useMemo(() => {
    const items = list.data?.items ?? []
    const role = search.schoolRole
    if (!role) return items
    return items.filter((u) => u.schoolRoles.some((r) => r.roles.includes(role) && (!school || r.schoolId === school)))
  }, [list.data, search.schoolRole, school])

  const schoolName = useMemo(() => {
    const names = new Map(schools.map((s) => [s.id, s.name]))
    return (schoolId: string) => names.get(schoolId)
  }, [schools])

  const invite = useSendInvitation()
  const showRefusal = useRefusalToast(t)
  const sendInvite = (target: Pick<UserResponseDto, 'userId' | 'firstName' | 'lastName' | 'email'>) => {
    invite.mutateAsync(target.userId).then(
      (result) => toast.success(t('usersAccess.invite.sent', { name: personName(target), date: formatSchoolDate(result.invitation.expiresAt, 'medium', { language }) })),
      (err: unknown) => showRefusal(err, target),
    )
  }
  const sendingId = invite.isPending ? invite.variables : undefined

  const [inviting, setInviting] = useState(false)
  const [inviteKeys] = useState(() => new IdempotencyKeys())

  const [rowDialog, setRowDialog] = useState<{ user: UserListItem; action: Exclude<RowAction, 'enable'> } | null>(null)
  const { enable } = useEnableAccount(t)
  const onRowAction = (target: UserListItem, action: RowAction) => {
    if (action === 'enable') enable(target)
    else setRowDialog({ user: target, action })
  }

  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [bulk, setBulk] = useState<{ action: 'changeRole' | 'disable'; users: UserListItem[] } | null>(null)
  const currentUserId = user?.id ?? ''
  const selectedUsers = useMemo(() => users.filter((u) => selected.has(u.userId)), [users, selected])

  // Each dialog gets the whole selection, so it can say who is left out and why.
  const selectionActions = useMemo<SelectionAction[]>(() => {
    const changeable = selectedUsers.filter((u) => u.userId !== currentUserId && u.accountStatus !== 'disabled').map((u) => u.userId)
    return [
      {
        id: 'change-role',
        label: t('usersAccess.selection.changeRole'),
        icon: <UserCog className="h-3.5 w-3.5" />,
        applicableIds: changeable,
        disabledReason: t('usersAccess.selection.noneForRole'),
        onAction: () => setBulk({ action: 'changeRole', users: selectedUsers }),
      },
      {
        id: 'disable',
        label: t('usersAccess.selection.disable'),
        icon: <UserX className="h-3.5 w-3.5" />,
        danger: true,
        applicableIds: changeable,
        disabledReason: t('usersAccess.selection.noneToDisable'),
        onAction: () => setBulk({ action: 'disable', users: selectedUsers }),
      },
    ]
  }, [selectedUsers, currentUserId, t])

  if (!user) {
    return <Navigate to="/login" />
  }

  const tabsBar = (
    <Tabs
      aria-label={t('usersAccess.tabs.label')}
      value={activeTab}
      onChange={(next) => setSearch({ tab: next === 'people' ? undefined : (next as AccessTab), person: undefined })}
      tabs={[
        ...(isTenantAdmin
          ? [
              { id: 'people', label: t('usersAccess.tabs.people') },
              { id: 'roles', label: t('usersAccess.tabs.roles') },
            ]
          : []),
        { id: 'activity', label: t('usersAccess.tabs.activity') },
      ]}
    />
  )

  if (activeTab === 'roles') {
    return (
      <AccessFrame title={t('usersAccess.title')} back={back}>
        {tabsBar}
        <RolesContent />
      </AccessFrame>
    )
  }

  if (activeTab === 'activity') {
    return (
      <AccessFrame title={t('usersAccess.title')} back={back}>
        {tabsBar}
        <AuditTrailContent embedded />
      </AccessFrame>
    )
  }

  if (!isTenantAdmin) {
    return (
      <PageShell as="div" variant="settings">
        <EmptyState size="page" icon={<ShieldX className="h-6 w-6" aria-hidden="true" />} title={t('usersAccess.denied.title')} description={t('usersAccess.denied.body')} />
      </PageShell>
    )
  }


  const filtered = hasFilters({ ...search, school })
  const clearFilters = () => {
    committed.current = undefined
    setText('')
    setSearch({ q: undefined, account: undefined, role: undefined, schoolRole: undefined, school: undefined })
  }
  const filterSummary = [
    search.q && `${t('usersAccess.toolbar.searchShort')} · “${search.q}”`,
    search.account && `${t('usersAccess.toolbar.account')} · ${t(`usersAccess.account.${search.account}`)}`,
    search.role && `${t('usersAccess.toolbar.role')} · ${t(`usersAccess.globalRole.${search.role}`)}`,
    search.schoolRole && `${t('usersAccess.toolbar.schoolRole')} · ${t(`usersAccess.schoolRole.${search.schoolRole}`)}`,
    school && `${t('usersAccess.toolbar.school')} · ${schoolName(school)}`,
  ]
    .filter(Boolean)
    .join(', ')

  const toggle = (userId: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })
  const toggleAll = () => setSelected(users.every((u) => selected.has(u.userId)) ? new Set() : new Set(users.map((u) => u.userId)))

  const exportCsv = () => {
    const head = (['name', 'email', 'globalRole', 'schoolRoles', 'account', 'lastSignIn'] as const).map((k) => t(`usersAccess.csv.${k}`))
    const body = users.map((u) => [
      personName(u),
      u.email,
      t(`usersAccess.globalRole.${u.globalRole}`),
      roleChips(u).map((c) => roleChipText(c, t, schoolName)).join('; '),
      t(`usersAccess.account.${u.accountStatus}`),
      u.lastLoginAt ? formatSchoolDate(u.lastLoginAt, 'medium', { language }) : '',
    ])
    const csv = [head, ...body].map((row) => row.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `users-${schoolToday()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const actions = (u: UserListItem) => (
    <PersonActions
      user={u}
      isSelf={u.userId === currentUserId}
      isLastAdmin={isLastActiveAdmin(u, census)}
      sending={sendingId === u.userId}
      t={t}
      onInvite={sendInvite}
      onAction={onRowAction}
    />
  )
  const openId = search.person
  const openPerson = (u: UserListItem) => setSearch({ person: openId === u.userId ? undefined : u.userId })
  const closePerson = () => setSearch({ person: undefined })
  const focusPerson = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-person-open="${id}"]`)?.focus())
  const viewProps = { users, t, language, schoolName, actions, openId, onOpen: openPerson, presenceMap: presence.data, isAdmin: isTenantAdmin }
  const spec = accessListSpec(viewProps)
  const turnPage = (next: (string | undefined)[]) => {
    setSelected(new Set())
    setPaging({ scope, cursors: next })
  }

  const retry = () => void list.refetch()
  const loadFailure = isFilterRefusal(list.error) ? (
    <InlineAlert variant="warning">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {t('listFilters.invalid')}
        <Button variant="outline" size="sm" onClick={clearFilters}>{t('usersAccess.empty.clear')}</Button>
      </span>
    </InlineAlert>
  ) : (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {t('usersAccess.error.load')}
        <Button variant="outline" size="sm" onClick={retry}>{t('usersAccess.error.retry')}</Button>
      </span>
    </InlineAlert>
  )

  const single = selectedUsers.length === 1 ? selectedUsers[0] : null
  const selecting = view === 'list' && selectedUsers.length > 0

  return (
    <AccessFrame title={t('usersAccess.title')} back={back}>
      {tabsBar}

      <PageHeader
        mode="pagebar"
        actions={[
          { label: t('usersAccess.invitePerson.open'), icon: <UserPlus className="h-4 w-4" aria-hidden="true" />, primary: true, onClick: () => setInviting(true) },
        ]}
      />

      <AccessPulse census={census} presenceMap={presence.data} t={t} language={language} tenantName={tenantName} />

      {selecting ? (
        <SelectionContextBar
          selectedCount={selectedUsers.length}
          totalCount={users.length}
          onClear={() => setSelected(new Set())}
          onSelectAll={() => setSelected(new Set(users.map((u) => u.userId)))}
          actions={selectionActions}
          aria-label={t('headerZone.selection.aria')}
          labels={{
            selected: (count) => t('headerZone.selection.selected', { count }),
            selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
            clear: t('headerZone.selection.clear'),
          }}
          peek={
            single ? (
              <span className="flex min-w-0 items-center gap-2">
                <Avatar name={personName(single)} src={personPicture('user', single.userId, single.avatarUrl)} size="sm" aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{personName(single)}</span>
                  <span className="block truncate text-2xs text-[rgb(var(--text-tertiary))]">
                    {single.email} · {t(`usersAccess.globalRole.${single.globalRole}`)}
                  </span>
                </span>
              </span>
            ) : undefined
          }
        />
      ) : (
        <ListToolbar
          layout="desktop"
          listName={t('usersAccess.title')}
          placeholder={t('usersAccess.toolbar.search')}
          searchLabel={t('usersAccess.toolbar.searchLabel')}
          maxLength={USER_SEARCH_MAX_LENGTH}
          search={text}
          onSearch={setText}
          debounceMs={0}
          minChars={1}
          chips={[]}
          onRemoveChip={() => undefined}
          controls={
            <>
              <PillSelect
                label={t('usersAccess.toolbar.account')}
                value={search.account ?? ''}
                active={!!search.account}
                hue="teal"
                options={[{ value: '', label: t('usersAccess.toolbar.all') }, ...ACCOUNT_STATUSES.map((s) => ({ value: s, label: t(`usersAccess.account.${s}`) }))]}
                onChange={(v) => setSearch({ account: (v || undefined) as AccountStatus | undefined })}
              />
              <PillSelect
                label={t('usersAccess.toolbar.role')}
                value={search.role ?? ''}
                active={!!search.role}
                hue="teal"
                options={[{ value: '', label: t('usersAccess.toolbar.all') }, ...GLOBAL_ROLES.map((r) => ({ value: r, label: t(`usersAccess.globalRole.${r}`) }))]}
                onChange={(v) => setSearch({ role: (v || undefined) as GlobalRole | undefined })}
              />
              <PillSelect
                label={t('usersAccess.toolbar.school')}
                value={school ?? ''}
                active={!!school}
                hue="teal"
                options={[{ value: '', label: t('usersAccess.toolbar.all') }, ...schools.map((s) => ({ value: s.id, label: s.name }))]}
                onChange={(v) => setSearch({ school: v || undefined })}
              />
              {search.schoolRole && (
                // Set by the Roles page's "Held by N" link: shown so it can be seen and cleared.
                <PillSelect
                  label={t('usersAccess.toolbar.schoolRole')}
                  value={search.schoolRole}
                  active
                  hue="teal"
                  options={[
                    { value: '', label: t('usersAccess.toolbar.all') },
                    ...abacSchoolRoleSchema.options.map((r) => ({ value: r, label: t(`usersAccess.schoolRole.${r}`) })),
                  ]}
                  onChange={(v) => setSearch({ schoolRole: (v || undefined) as AbacSchoolRole | undefined })}
                />
              )}
            </>
          }
          end={
            <>
              <SegmentedControl
                aria-label={t('usersAccess.toolbar.view')}
                value={view}
                onChange={(v) => {
                  setSelected(new Set())
                  setSearch({ view: v === defaultView ? undefined : v === 'cards' ? 'cards' : 'list' })
                }}
                tabs={[
                  { id: 'list', label: <span className="inline-flex items-center gap-1.5"><List className="h-3.5 w-3.5" aria-hidden="true" />{t('usersAccess.toolbar.list')}</span> },
                  { id: 'cards', label: <span className="inline-flex items-center gap-1.5"><LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />{t('usersAccess.toolbar.cards')}</span> },
                ]}
              />
              <IconButton variant="outline" icon={Download} label={t('usersAccess.toolbar.export')} onClick={exportCsv} disabled={users.length === 0} />
            </>
          }
        />
      )}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          {list.isError && users.length > 0 && loadFailure}

          {list.isPending ? (
            <div className="h-96 animate-pulse rounded-2xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
          ) : users.length === 0 && list.isError ? (
            loadFailure
          ) : users.length === 0 ? (
            <EmptyState
              className="rounded-2xl border border-dashed border-[rgb(var(--border-primary)/0.5)]"
              icon={<Search className="h-6 w-6" aria-hidden="true" />}
              title={filtered ? t('usersAccess.empty.noMatch') : t('usersAccess.empty.none')}
              description={filtered ? filterSummary : undefined}
              action={
                filtered ? (
                  <Button variant="outline" size="sm" onClick={clearFilters}>
                    {t('usersAccess.empty.clear')}
                  </Button>
                ) : undefined
              }
            />
          ) : view === 'cards' ? (
            <PeopleCards {...viewProps} />
          ) : (
            <PeopleList {...viewProps} spec={spec} selection={{ selected, onToggle: toggle, onToggleAll: toggleAll }} />
          )}

          {(users.length > 0 || cursors.length > 1) && (
            <CursorPager
              page={cursors.length}
              hasPrev={cursors.length > 1}
              hasNext={!!list.next}
              onPrev={() => turnPage(cursors.slice(0, -1))}
              onNext={() => list.next && turnPage([...cursors, list.next])}
              size={size}
              sizes={ACCESS_PAGE_SIZES}
              onSize={(n) => setSearch({ size: n === ACCESS_PAGE_SIZE ? undefined : n })}
              loading={list.isPlaceholderData}
              labels={{ page: pagerLabels.page }}
            />
          )}
        </div>

        {openId && (
          <div className="order-first xl:sticky xl:top-4 xl:order-none xl:w-96 xl:flex-none">
            <PersonDrawer
              key={openId}
              userId={openId}
              row={users.find((u) => u.userId === openId)}
              isSelf={openId === currentUserId}
              schools={schools}
              schoolName={schoolName}
              t={t}
              language={language}
              sending={sendingId === openId}
              onResend={sendInvite}
              onClose={closePerson}
              returnFocus={() => focusPerson(openId)}
            />
          </div>
        )}
      </div>

      {inviting && (
        <InvitePersonDialog
          schools={schools}
          keys={inviteKeys}
          t={t}
          language={language}
          onClose={() => setInviting(false)}
          onInvited={(userId) => {
            setInviting(false)
            setSearch({ person: userId })
          }}
          onFind={(email) => {
            setInviting(false)
            committed.current = email
            setText(email)
            setSearch({ q: email, account: undefined, role: undefined, schoolRole: undefined, school: undefined, person: undefined })
          }}
        />
      )}
      {rowDialog?.action === 'changeRole' && <ChangeRoleModal user={rowDialog.user} t={t} onClose={() => setRowDialog(null)} />}
      {rowDialog?.action === 'disable' && <DisableAccountDialog person={rowDialog.user} t={t} onClose={() => setRowDialog(null)} />}
      {rowDialog?.action === 'cancelInvite' && <DeleteAccountDialog person={rowDialog.user} t={t} onClose={() => setRowDialog(null)} />}

      {bulk?.action === 'changeRole' && (
        <BulkChangeRoleDialog users={bulk.users} currentUserId={currentUserId} t={t} onClose={() => setBulk(null)} onDone={() => setSelected(new Set())} />
      )}
      {bulk?.action === 'disable' && (
        <BulkDisableDialog users={bulk.users} currentUserId={currentUserId} t={t} onClose={() => setBulk(null)} onDone={() => setSelected(new Set())} />
      )}
    </AccessFrame>
  )
}

/** Desktop: the settings page. Phone: a pushed screen with no module switch (spike Y-5). */
function AccessFrame({ title, back, children }: { title: string; back: MobilePageBack; children: ReactNode }) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back} titleDisplay="hidden">
        {children}
      </MobilePageFrame>
    )
  }
  return (
    <PageShell as="div" variant="settings" className="flex flex-col gap-5">
      <h1 className="sr-only">{title}</h1>
      {children}
    </PageShell>
  )
}
