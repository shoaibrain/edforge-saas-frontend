/**
 * Users & Access (/settings/organization/access): the people on the table kit (FS-13), filled by the access table sheet: search,
 * account presets, Role and School dropdowns, all sent to `GET /users` and kept
 * in the address; one server page at a time, 25 rows by default (25 / 50 /
 * 100, `size` in the URL), Previous and Next by the server's cursor (S8-09);
 * a phone loads the next people under them as the list's end comes near (SC-17).
 * Rows still waiting to sign in carry Resend or New invite; ticked rows get
 * Change role and Disable. A row or card opens the person's quick look
 * (`?person=<id>`), which holds every other account change; Invite a person
 * creates an account and opens it.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useSearch } from '@tanstack/react-router'
import { Download, UserCog, UserPlus, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'
import {
  Button,
  CursorPager,
  DataTable,
  EmptyState,
  InlineAlert,
  MobilePageFrame,
  NoAccess,
  PageHeader,
  PageShell,
  SERVER_SEARCH_DEBOUNCE_MS,
  Tabs,
  useIsPhone,
  useListSelection,
  usePagerLabels,
  useTableUrlState,
  type ListSearch,
  type MobilePageBack,
  type MobilePageFrameProps,
  type SheetBulkAction,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { BulkChangeRoleDialog, BulkDisableDialog } from '@/components/users-access/BulkAccessDialogs'
import { InvitePersonDialog } from '@/components/users-access/InvitePersonDialog'
import { InviteButton, accessSheet } from '@/components/users-access/access-spec'
import { PersonDrawer } from '@/components/users-access/PersonDrawer'
import { useRefusalToast } from '@/components/users-access/useAccountWrites'
import { useAccountCensus, usePresenceSummary, useSendInvitation, useUsers, useUsersPage } from '@/hooks/useUsers'
import { RolesContent } from '@/pages/people/roles'
import { AuditTrailContent } from '@/pages/settings/audit'
import { useShell } from '@/lib/shell-context'
import {
  ACCESS_PAGE_SIZE,
  ACCESS_PAGE_SIZES,
  hasFilters,
  isFilterRefusal,
  knownSchool,
  pageParamsOf,
  personName,
  roleChipText,
  roleChips,
  type AccessSearch,
  type AccessTab,
  type Translate,
} from '@/lib/users-access'
import { useSettledQuery } from '@edforge/api-client/settled-term'
import type { UserListItem, UserResponseDto } from '@/services/users.service'
import { useAuthStore } from '@/stores/auth.store'
import { useSetupBack } from '@/pages/settings/phone/shared'

export default function PeopleSettingsPage() {
  const { t: translate, i18n } = useTranslation('settings')
  const t: Translate = useCallback((key, values) => translate(key, values), [translate])
  const language = i18n.language ?? 'en'
  const user = useAuthStore((s) => s.user)
  const { availableSchools } = useShell()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as AccessSearch
  const isTenantAdmin = user?.globalRole === 'TenantAdmin'
  const activeTab: AccessTab = isTenantAdmin ? (search.tab ?? 'people') : 'activity'
  const back = useSetupBack(t('root.back'), '/settings')
  // List or Cards on iPad and desktop; a phone always gets the kit's list rows (DT-5).
  const view = search.view ?? 'list'

  const setSearch = useCallback(
    (patch: Partial<AccessSearch> | ListSearch) =>
      void navigate({ to: '/settings/organization/access', search: ((prev: AccessSearch) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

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
  const people = isTenantAdmin && activeTab === 'people'
  const settled = useSettledQuery(params)
  const phone = useIsPhone()
  const reading = people && !settled.hold
  const paged = useUsersPage(settled.query, reading && !phone)
  const { cursor: _page, ...everyPage } = settled.query
  const grown = useUsers(everyPage, reading && phone)
  const list = phone ? grown : paged
  const hasNext = phone ? grown.hasNextPage : !!paged.next
  const census = useAccountCensus(people)
  const presence = usePresenceSummary(people)
  const pagerLabels = usePagerLabels()
  // The server filters by school role; the rows are checked here too, so a server that ignores the filter cannot show everyone under a role chip (#1194).
  const users = useMemo(() => {
    const items = phone ? (grown.data?.pages.flatMap((p) => p.items) ?? []) : (paged.data?.items ?? [])
    const role = search.schoolRole
    if (!role) return items
    return items.filter((u) => u.schoolRoles.some((r) => r.roles.includes(role) && (!school || r.schoolId === school)))
  }, [phone, grown.data, paged.data, search.schoolRole, school])

  const namesakes = useMemo(() => {
    const names = users.map(personName)
    return new Set(names.filter((name, i) => names.indexOf(name) !== i))
  }, [users])

  const schoolName = useMemo(() => {
    const names = new Map(schools.map((s) => [s.id, s.name]))
    return (schoolId: string) => names.get(schoolId)
  }, [schools])

  // The server may answer a page with no match and more to read: an empty phone list reads on before it says "no one".
  const endFailed = phone && grown.isFetchNextPageError
  const readOn = phone && users.length === 0 && !!grown.hasNextPage && !endFailed
  const { fetchNextPage, isFetching, isFetchingNextPage } = grown
  // Never cancels a read under way: a refresh after an invite or a change finishes first.
  const loadNext = useCallback(() => void fetchNextPage({ cancelRefetch: false }), [fetchNextPage])
  useEffect(() => {
    if (readOn && !isFetching) loadNext()
  }, [readOn, isFetching, loadNext])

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

  const [bulk, setBulk] = useState<{ action: 'changeRole' | 'disable'; users: readonly UserListItem[] } | null>(null)
  const currentUserId = user?.id ?? ''
  // Each dialog gets the whole selection, so it can say who is left out and why.
  const bulkActions = useMemo<SheetBulkAction<UserListItem>[]>(() => {
    const changeable = (rows: readonly UserListItem[]) => rows.some((u) => u.userId !== currentUserId && u.accountStatus !== 'disabled')
    return [
      {
        id: 'disable',
        label: () => t('usersAccess.selection.disable'),
        icon: <UserX className="h-4 w-4" aria-hidden="true" />,
        danger: true,
        disabledReason: (rows) => (changeable(rows) ? undefined : t('usersAccess.selection.noneToDisable')),
        run: (rows) => setBulk({ action: 'disable', users: rows }),
      },
      {
        id: 'change-role',
        label: () => t('usersAccess.selection.changeRole'),
        icon: <UserCog className="h-4 w-4" aria-hidden="true" />,
        primary: true,
        disabledReason: (rows) => (changeable(rows) ? undefined : t('usersAccess.selection.noneForRole')),
        run: (rows) => setBulk({ action: 'changeRole', users: rows }),
      },
    ]
  }, [currentUserId, t])

  const sheet = accessSheet({
    t,
    language,
    schoolName,
    schools,
    presenceMap: presence.data,
    schoolRoleOn: !!search.schoolRole,
    invite: (u) => <InviteButton user={u} sending={sendingId === u.userId} t={t} onInvite={sendInvite} />,
    bulk: bulkActions,
    namesakes,
  })
  const url = useTableUrlState(search as Record<string, unknown>, setSearch, sheet, { sizes: ACCESS_PAGE_SIZES })
  const selection = useListSelection({ pageIds: users.map((u) => u.userId), resetKey: scope + String(cursor) })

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
        <NoAccess title={t('usersAccess.denied.title')} who={t('usersAccess.denied.body')} />
      </PageShell>
    )
  }

  const filtered = hasFilters({ ...search, school })
  const filterSummary = [
    search.q && `${t('usersAccess.toolbar.searchShort')} · “${search.q}”`,
    search.account && `${t('usersAccess.toolbar.account')} · ${t(`usersAccess.account.${search.account}`)}`,
    search.role && `${t('usersAccess.toolbar.role')} · ${t(`usersAccess.globalRole.${search.role}`)}`,
    search.schoolRole && `${t('usersAccess.toolbar.schoolRole')} · ${t(`usersAccess.schoolRole.${search.schoolRole}`)}`,
    school && `${t('usersAccess.toolbar.school')} · ${schoolName(school)}`,
  ]
    .filter(Boolean)
    .join(', ')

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
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = href
    link.download = `users-${schoolToday()}.csv`
    link.click()
    URL.revokeObjectURL(href)
  }

  const openId = search.person
  const openPerson = (u: UserListItem | undefined) => setSearch({ person: !u || openId === u.userId ? undefined : u.userId })
  const closePerson = () => setSearch({ person: undefined })
  const focusPerson = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const turnPage = (next: (string | undefined)[]) => {
    selection.clear()
    setPaging({ scope, cursors: next })
  }

  const retry = () => (endFailed ? loadNext() : void list.refetch())
  const loadFailure = isFilterRefusal(list.error) ? (
    <InlineAlert variant="warning">
      <span className="flex flex-wrap items-center justify-between gap-3">
        {t('listFilters.invalid')}
        <Button variant="outline" size="sm" onClick={url.clear}>{t('usersAccess.empty.clear')}</Button>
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

  // Counts add up only for the whole list: with a search or a dropdown on, the presets go without them (DT-1).
  const counted = census.kind === 'counted' && !search.q && !search.role && !school && !search.schoolRole ? census.counts : null
  const counts = counted ? { '': counted.people, active: counted.active, invited: counted.invited, expired: counted.expired, disabled: counted.disabled } : undefined
  // How many the list holds under the pressed preset.
  const inList = counted ? counted[search.account ?? 'people'] : undefined
  const state = list.isPending || readOn ? 'loading' : users.length > 0 ? null : list.isError ? 'error' : filtered ? 'filtered' : 'empty'

  return (
    <AccessFrame
      title={t('usersAccess.title')}
      back={back}
      primaryAction={{ label: t('usersAccess.invitePerson.open'), icon: UserPlus, onPress: () => setInviting(true) }}
    >
      {tabsBar}

      {!phone && (
        <PageHeader
          mode="pagebar"
          actions={[{ label: t('usersAccess.invitePerson.open'), icon: <UserPlus className="h-4 w-4" aria-hidden="true" />, primary: true, onClick: () => setInviting(true) }]}
        />
      )}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {list.isError && !endFailed && users.length > 0 && loadFailure}

          <DataTable
            sheet={sheet}
            rows={users}
            url={url}
            counts={counts}
            total={counted && !hasNext && cursors.length === 1 ? counted.people : undefined}
            selection={selection}
            openId={openId}
            onOpen={openPerson}
            beside={!!openId}
            view={view}
            onView={(v) => {
              selection.clear()
              setSearch({ view: v === 'list' ? undefined : v })
            }}
            more={[{ label: t('usersAccess.toolbar.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: exportCsv, disabled: users.length === 0 }]}
            state={state}
            onRetry={retry}
            cause={filterSummary || undefined}
            stateView={
              state === 'error' ? (
                loadFailure
              ) : state === 'filtered' ? (
                <EmptyState
                  className="rounded-2xl bg-background-secondary"
                  title={t('usersAccess.empty.noMatch')}
                  description={filterSummary}
                  action={<Button variant="outline" size="sm" onClick={url.clear}>{t('usersAccess.empty.clear')}</Button>}
                />
              ) : undefined
            }
            searchDebounceMs={SERVER_SEARCH_DEBOUNCE_MS}
            foot={phone && inList !== undefined ? <span aria-live="polite">{pagerLabels.shown(users.length, inList)}</span> : undefined}
            onEndReached={phone && hasNext && !isFetching && !endFailed ? loadNext : undefined}
            loadingMoreLabel={phone && isFetchingNextPage ? translate('hig.loading', { ns: 'common' }) : undefined}
          />
          {endFailed && users.length > 0 && !isFetchingNextPage && loadFailure}

          {!phone && (users.length > 0 || cursors.length > 1) && (
            <CursorPager
              page={cursors.length}
              hasPrev={cursors.length > 1}
              hasNext={hasNext}
              onPrev={() => turnPage(cursors.slice(0, -1))}
              onNext={() => paged.next && turnPage([...cursors, paged.next])}
              size={size}
              sizes={ACCESS_PAGE_SIZES}
              onSize={(n) => setSearch({ size: n === ACCESS_PAGE_SIZE ? undefined : n })}
              loading={paged.isPlaceholderData}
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
            setSearch({ q: email, account: undefined, role: undefined, schoolRole: undefined, school: undefined, person: undefined })
          }}
        />
      )}

      {bulk?.action === 'changeRole' && (
        <BulkChangeRoleDialog users={[...bulk.users]} currentUserId={currentUserId} t={t} onClose={() => setBulk(null)} onDone={selection.clear} />
      )}
      {bulk?.action === 'disable' && (
        <BulkDisableDialog users={[...bulk.users]} currentUserId={currentUserId} t={t} onClose={() => setBulk(null)} onDone={selection.clear} />
      )}
    </AccessFrame>
  )
}

/** Desktop: the settings page. Phone: a pushed screen with no module switch (spike Y-5). */
function AccessFrame({ title, back, primaryAction, children }: { title: string; back: MobilePageBack; primaryAction?: MobilePageFrameProps['primaryAction']; children: ReactNode }) {
  const phone = useIsPhone()
  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} back={back} titleDisplay="hidden" primaryAction={primaryAction}>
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
