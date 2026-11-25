/**
 * Staff Directory Page — canonical list recipe (T5.2)
 *
 * PageHeader (pagebar, ⑧ AttentionCorner pill in the attention slot) →
 * StatBand → shared DataTable with the unified toolbar (search · role
 * presets · Role facet · Export CSV) and ⑨ SelectionContextBar
 * (Export selected · Archive selected).
 *
 * StatBand counts come from `GET /staff/summary` (the school's whole staff,
 * not the loaded page). Teachers, Support and the unassigned-department
 * signal have no summary field (backend ask B22), so they count the
 * UNFILTERED roster (the People Overview's query), and Teachers and Support
 * show only once all of it is loaded. The table runs `useStaffList` with the
 * search and filters; with none applied its key is the roster's, so one
 * request serves both.
 */

import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Archive, Download, UserPlus } from 'lucide-react'
import { localDigits } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import {
  Avatar,
  AttentionCorner,
  AttentionCornerPill,
  AttentionCornerShade,
  Button,
  Container,
  ErrorState,
  focusRing,
  PageHeader,
  Select,
  SelectionContextBar,
  StatBand,
  useSignalAcks,
  type SelectionAction,
  type SelectOption,
  type Signal,
  type StatMetric,
  useServerSearch,
} from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import type { RowSelectionState } from '@tanstack/react-table'
import type { StaffResponseDto } from '@aibrains/shared-types'
import type { StaffRole, EmploymentStatus } from '@aibrains/shared-types'
import { useIsTenantAdmin, usePermission } from '@edforge/abac'
import { csvCell } from '@edforge/ui/csv'
import { getRoleI18nKey } from '../components/staff/StaffRoleBadge'

import { useModalState, useStaffList, useStaffSummary } from '../hooks'
import { useActiveSchoolId } from '../stores/app.store'
import {
  ArchiveStaffDialog,
  BulkDeleteStaffModal,
  CreateUserModal,
  EditStaffModal,
  EmploymentStatusDialog,
  GiveLoginDialog,
  StaffTable,
  StaffDrawer,
} from '../components/staff'
import { parseApiError } from '../services/people.service'

// ============================================================================
// CONSTANTS
// ============================================================================

const ROLE_FILTER_VALUES: StaffRole[] = [
  'teacher', 'principal', 'vice_principal', 'counselor', 'librarian',
  'nurse', 'admin_staff', 'support_staff', 'it_staff', 'substitute', 'contractor',
]

type QuickFilter = 'all' | 'teacher' | 'principal' | 'support'

// ============================================================================
// FILTER STATE
// ============================================================================

interface StaffFilters {
  role?: StaffRole
  employmentStatus?: EmploymentStatus
}

// ============================================================================
// CSV EXPORT (shared by the toolbar button and the selection-bar action)
// ============================================================================

type Translate = ReturnType<typeof useTranslation>['t']

function exportStaffCsv(rows: StaffResponseDto[], t: Translate) {
  if (rows.length === 0) return
  const headers = [
    t('export.headers.name'),
    t('export.headers.email'),
    t('export.headers.role'),
    t('export.headers.status'),
    t('export.headers.phone'),
    t('export.headers.hireDate'),
  ]
  const body = rows.map((s) => [
    `${s.firstName} ${s.lastSurname}`,
    s.email || '',
    s.role || '',
    s.employmentStatus || '',
    s.phone || '',
    s.hireDate ? new Date(s.hireDate).toLocaleDateString() : '',
  ])
  const csvContent = [headers, ...body]
    .map((r) => r.map(csvCell).join(','))
    .join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `staff-directory-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================

export default function StaffPage() {
  const { t, i18n } = useTranslation('people')
  const count = (n: number) => localDigits(n, i18n?.language)
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId()

  // ABAC permission checks. Creating a staff record is TenantAdmin only on the server.
  const isTenantAdmin = useIsTenantAdmin()
  const canCreate = isTenantAdmin
  const canEdit = usePermission('edit', 'staff')
  const canDelete = usePermission('delete', 'staff')

  // Server search: debounced, in the URL (?q=)
  const search = useServerSearch('people.staff')

  // Filter state
  const [filters, setFilters] = useState<StaffFilters>({})
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all')

  const updateFilter = <K extends keyof StaffFilters>(key: K, value: StaffFilters[K]) => {
    setFilters((prev) => {
      const next = { ...prev }
      if (value) {
        next[key] = value
      } else {
        delete next[key]
      }
      return next
    })
  }

  // Quick filter preset handler (unified-toolbar presets)
  const handleQuickFilter = (chip: QuickFilter) => {
    setQuickFilter(chip)
    if (chip === 'all') {
      updateFilter('role', undefined)
    } else if (chip === 'teacher') {
      updateFilter('role', 'teacher')
    } else if (chip === 'principal') {
      updateFilter('role', 'principal')
    } else if (chip === 'support') {
      updateFilter('role', 'support_staff')
    }
  }

  // Modal state management
  const modal = useModalState<StaffResponseDto>()

  const listFilters = {
    ...(schoolId ? { schoolId } : {}),
    ...(search.search ? { search: search.search } : {}),
    ...filters,
  }
  const {
    items: staffMembers,
    isLoading,
    error,
    refetch,
    hasMore,
    isFetchingNextPage,
    loadMore,
    partial,
  } = useStaffList(listFilters)

  const { items: allStaff, isLoading: rosterLoading, hasMore: rosterHasMore, partial: rosterPartial } = useStaffList(
    schoolId ? { schoolId } : undefined,
  )
  const rosterComplete = !rosterLoading && !rosterHasMore && !rosterPartial
  const { data: summary, restricted: summaryRestricted } = useStaffSummary(schoolId)
  const summarySub = summaryRestricted ? t('stats.tags.notForRole') : undefined

  const [endEmploymentFor, setEndEmploymentFor] = useState<StaffResponseDto | null>(null)
  const [giveLoginFor, setGiveLoginFor] = useState<StaffResponseDto | null>(null)

  const stats = useMemo(() => {
    const teachers = allStaff.filter((s) => s.role === 'teacher').length
    const support = allStaff.filter(
      (s) => s.role === 'support_staff' || s.role === 'admin_staff' || s.role === 'it_staff',
    ).length
    return {
      teachers,
      support,
      unassigned: allStaff.filter((s) => !s.departmentName).length,
    }
  }, [allStaff])
  const noAccess = summary?.byAccessStatus.none ?? 0
  const activeStaff = summary?.byEmploymentStatus.active ?? 0

  // ── ⑧ Attention Corner signals (spec §7b) — same ids as the Overview so
  // acknowledgements roam between the two pages. No `fix` link: this page IS
  // the fixing surface.
  const { acked, ack, unack } = useSignalAcks()
  const signals: Signal[] = []
  if (!rosterLoading && stats.unassigned > 0) {
    signals.push({
      id: 'people.unassignedDepartment',
      severity: 'warn',
      domain: t('headerZone.domains.capacity'),
      title: t('overview.signals.unassignedTitle', { count: stats.unassigned }),
      description: t('overview.signals.unassignedDescription'),
    })
  }
  if (noAccess > 0) {
    signals.push({
      id: 'people.noSystemAccess',
      severity: 'info',
      domain: t('headerZone.domains.dataQuality'),
      title: t('overview.signals.noAccessTitle', { count: noAccess }),
      description: t('overview.signals.noAccessDescription'),
    })
  }

  // ── StatBand metrics (calm; mirror the Overview's signatures) ────────────
  const metrics: StatMetric[] = [
    {
      label: t('stats.totalStaff'),
      value: summary ? count(summary.total) : '—',
      iconSignature: 'people',
      state: 'normal',
      primary: true,
      sub: summary
        ? activeStaff === summary.total
          ? t('stats.tags.allActive')
          : t('stats.tags.activeCount', { count: activeStaff })
        : summarySub,
    },
    {
      label: t('stats.teachers'),
      value: rosterComplete ? count(stats.teachers) : '—',
      iconSignature: 'academics',
      state: 'normal',
      sub: rosterComplete ? t('stats.tags.active') : t('stats.tags.countedWhenLoaded'),
    },
    {
      label: t('stats.supportStaff'),
      value: rosterComplete ? count(stats.support) : '—',
      iconSignature: 'staff',
      state: rosterComplete && stats.support === 0 ? 'muted' : 'normal',
      sub: !rosterComplete ? t('stats.tags.countedWhenLoaded') : stats.support > 0 ? t('stats.tags.active') : t('stats.tags.noneYet'),
    },
    {
      label: t('stats.systemAccess'),
      value: summary ? count(summary.byAccessStatus.active) : '—',
      iconSignature: 'security',
      state: 'normal',
      sub: summary ? t('stats.tags.noAccess', { count: noAccess }) : summarySub,
    },
  ]

  // ── ⑨ Selection Context Bar ───────────────────────────────────────────────
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  const [bulkDeleteTarget, setBulkDeleteTarget] = useState<StaffResponseDto[] | null>(null)

  const selectedStaff = useMemo(() => {
    const ids = new Set(Object.keys(rowSelection).filter((id) => rowSelection[id]))
    return staffMembers.filter((s) => ids.has(s.staffId))
  }, [rowSelection, staffMembers])

  const selectionActions = useMemo<SelectionAction[]>(() => {
    const byId = new Map(selectedStaff.map((s) => [s.staffId, s]))
    const rowsFor = (ids: string[]) =>
      ids.map((id) => byId.get(id)).filter((s): s is StaffResponseDto => !!s)
    const allIds = selectedStaff.map((s) => s.staffId)
    return [
      {
        id: 'export-selected',
        label: t('staffDirectory.bulk.exportSelected'),
        icon: <Download className="h-3.5 w-3.5" />,
        applicableIds: allIds,
        onAction: (ids) => exportStaffCsv(rowsFor(ids), t),
      },
      {
        id: 'delete',
        label: t('staffDirectory.bulk.deleteSelected'),
        icon: <Archive className="h-3.5 w-3.5" />,
        danger: true,
        applicableIds: allIds,
        locked: !canDelete,
        lockedReason: t('staffDirectory.bulk.requiresDelete'),
        onAction: (ids) => setBulkDeleteTarget(rowsFor(ids)),
      },
    ]
  }, [selectedStaff, canDelete, t])

  const singleSelected = selectedStaff.length === 1 ? selectedStaff[0] : null
  const selectionBar = (
    <SelectionContextBar
      selectedCount={selectedStaff.length}
      totalCount={staffMembers.length}
      onClear={() => setRowSelection({})}
      onSelectAll={() =>
        setRowSelection(Object.fromEntries(staffMembers.map((s) => [s.staffId, true])))
      }
      actions={selectionActions}
      aria-label={t('dataTable.selection.aria')}
      labels={{
        selected: (count) => t('dataTable.selection.selected', { count }),
        selectAll: (total) => t('dataTable.selection.selectAll', { count: total }),
        clear: t('dataTable.selection.clear'),
      }}
      peek={
        singleSelected ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={`${singleSelected.firstName} ${singleSelected.lastSurname}`}
              src={avatarUrl('staff', singleSelected.staffId)}
              size="sm"
              className="flex-shrink-0"
              aria-hidden
            />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[rgb(var(--text-primary))]">
                {singleSelected.firstName} {singleSelected.lastSurname}
              </div>
              <div className="truncate text-2xs text-[rgb(var(--text-tertiary))]">
                {singleSelected.role
                  ? t(`roles.${getRoleI18nKey(singleSelected.role)}`, { defaultValue: singleSelected.role })
                  : t('common.unknown')}
                {singleSelected.email ? ` · ${singleSelected.email}` : ''}
              </div>
            </div>
          </div>
        ) : undefined
      }
    />
  )

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedForDrawer, setSelectedForDrawer] = useState<StaffResponseDto | null>(null)

  // The row as last read, so a write made from the drawer shows in it.
  const drawerStaff = staffMembers.find((s) => s.staffId === selectedForDrawer?.staffId) ?? selectedForDrawer

  const handleViewStaff = (staff: StaffResponseDto) => {
    setSelectedForDrawer(staff)
    setDrawerOpen(true)
  }

  const handleCloseDrawer = () => {
    setDrawerOpen(false)
    setSelectedForDrawer(null)
  }

  // Error state
  if (error && !isLoading) {
    const { message, isRetryable } = parseApiError(error)
    return (
      <Container size="full" padding="lg" className="py-6">
        <ErrorState
          title={t('error.failedToLoad')}
          description={message}
          action={
            isRetryable ? (
              <button
                type="button"
                onClick={() => refetch()}
                className={`inline-flex h-9 items-center rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-3.5 text-xs font-medium text-[rgb(var(--text-secondary))] transition-colors hover:bg-[rgb(var(--background-tertiary))] ${focusRing}`}
              >
                {t('error.tryAgain')}
              </button>
            ) : undefined
          }
        />
      </Container>
    )
  }

  const roleOptions: SelectOption[] = ROLE_FILTER_VALUES.map((role) => ({
    value: role,
    label: t(`roles.${getRoleI18nKey(role)}`, { defaultValue: role }),
  }))

  return (
    <Container size="full" padding="lg" className="overflow-auto py-6">
      {/* Screen-reader page heading (breadcrumb names the page visually) */}
      <h1 className="sr-only">{t('staffDirectory.title')}</h1>

      {/* ---- ⑧ Header zone — attention pill left, actions right ---- */}
      <div className="mb-4">
        <AttentionCorner
          signals={signals}
          acked={acked}
          onAck={ack}
          onUnack={unack}
          labels={{
            needAttention: t('headerZone.needAttention'),
            allClear: t('headerZone.allClear'),
            region: t('headerZone.region'),
            minimize: t('headerZone.minimize'),
            acknowledge: t('headerZone.acknowledge'),
            acknowledged: t('headerZone.acknowledged'),
            acknowledgedHint: t('headerZone.acknowledgedHint'),
            dismiss: t('headerZone.dismiss'),
            emptyTitle: t('headerZone.emptyTitle'),
          }}
        >
          <PageHeader
            mode="pagebar"
            attention={<AttentionCornerPill data-testid="attention-pill" byDomain formatCount={count} />}
            actions={
              canCreate
                ? [
                    {
                      label: t('quickAdd.menuLabel'),
                      icon: <UserPlus className="h-3.5 w-3.5" />,
                      onClick: () => modal.openCreate(),
                    },
                    {
                      label: t('staffDirectory.addStaff'),
                      icon: <UserPlus className="h-3.5 w-3.5" />,
                      primary: true,
                      onClick: () => navigate({ to: '/staff/new' }),
                    },
                  ]
                : []
            }
          />
          <AttentionCornerShade />
        </AttentionCorner>
      </div>

      {/* ---- StatBand — roster KPIs (unfiltered) ---- */}
      <div className="mb-4">
        <StatBand metrics={metrics} ariaLabel={t('overview.kpi.region')} />
      </div>

      {/* ---- Staff table — unified toolbar + ⑨ selection ---- */}
      <StaffTable
        staff={staffMembers}
        isLoading={isLoading}
        onAddStaff={canCreate ? () => navigate({ to: '/staff/new' }) : undefined}
        onViewStaff={handleViewStaff}
        searchPlaceholder={t('staffDirectory.searchPlaceholder')}
        {...search.tableProps}
        presets={(['all', 'teacher', 'principal', 'support'] as QuickFilter[]).map((chip) => ({
          value: chip,
          label: t(`quickFilters.${chip}`),
        }))}
        activePreset={quickFilter}
        onPresetChange={(v) => handleQuickFilter(v as QuickFilter)}
        primaryFilter={
          /* Department facet returns when the people app productizes a
             departments source (useDepartments in the staff wizard). */
          <Select
            size="sm"
            className="w-44"
            aria-label={t('filters.roleAria')}
            options={roleOptions}
            value={filters.role ?? null}
            onChange={(value) => {
              updateFilter('role', (value as StaffRole) || undefined)
              setQuickFilter('all')
            }}
            placeholder={t('filters.allRoles')}
            clearable
            buttonClassName="border-[rgb(var(--border-primary)/0.35)]"
          />
        }
        toolbarExtra={
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportStaffCsv(staffMembers, t)}
            disabled={staffMembers.length === 0}
            className="border-[rgb(var(--border-primary)/0.35)]"
          >
            <Download className="h-3.5 w-3.5" />
            {t('filters.exportCsv')}
          </Button>
        }
        hasMore={hasMore}
        isFetchingMore={isFetchingNextPage}
        onLoadMore={loadMore}
        partial={partial}
        selectionBar={selectionBar}
        rowSelection={rowSelection}
        onRowSelectionChange={setRowSelection}
      />

      {/* STAFF DRAWER */}
      <StaffDrawer
        open={drawerOpen}
        onClose={handleCloseDrawer}
        staff={drawerStaff}
        onEdit={canEdit ? (s: StaffResponseDto) => modal.openEdit(s) : undefined}
        onDelete={canDelete ? (s: StaffResponseDto) => modal.openDelete(s) : undefined}
        onGiveLogin={isTenantAdmin ? setGiveLoginFor : undefined}
      />

      {/* CREATE USER MODAL */}
      <CreateUserModal
        open={modal.mode === 'create'}
        onClose={modal.close}
      />

      {/* EDIT STAFF MODAL */}
      <EditStaffModal
        open={modal.mode === 'edit'}
        onClose={modal.close}
        staff={modal.data}
      />

      {/* ARCHIVE (single-row, via drawer) */}
      {modal.mode === 'delete' && modal.data && (
        <ArchiveStaffDialog
          staff={modal.data}
          onClose={modal.close}
          onArchived={handleCloseDrawer}
          onEndEmployment={(s) => {
            modal.close()
            setEndEmploymentFor(s)
          }}
        />
      )}

      {endEmploymentFor && <EmploymentStatusDialog staff={endEmploymentFor} onClose={() => setEndEmploymentFor(null)} />}

      {giveLoginFor && <GiveLoginDialog staff={giveLoginFor} onClose={() => setGiveLoginFor(null)} />}

      {/* ⑨ BULK DELETE (selection bar) */}
      <BulkDeleteStaffModal
        open={!!bulkDeleteTarget}
        staff={bulkDeleteTarget ?? []}
        onClose={() => setBulkDeleteTarget(null)}
        onComplete={() => setRowSelection({})}
      />
    </Container>
  )
}
