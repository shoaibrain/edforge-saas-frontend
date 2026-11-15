/**
 * Teachers / Faculty Directory Module
 *
 * Read-only directory of school staff with profile drawer.
 * Uses the existing staff service with User/Staff fallback.
 */

import { useState, useMemo } from 'react'
import {
  Users,
  GraduationCap,
  UserCheck,
  Briefcase,
} from 'lucide-react'
import { useActiveSchoolId } from '../../stores/app.store'
import { ContextBar, useServerSearch, lastPagePartial } from '@edforge/ui'
import { useSchoolStaffPages } from '../../hooks/useStaff'
import { TeacherTable } from '../../components/teachers/TeacherTable'
import { TeacherDetailDrawer } from '../../components/teachers/TeacherDetailDrawer'
import { useAcademicsI18n } from '../../lib/i18n'

// ============================================================================
// STAT CARD
// ============================================================================

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  bg,
}: {
  icon: typeof Users
  label: string
  value: string | number
  accent: string
  bg: string
}) {
  return (
    <div className="bg-surface-secondary rounded-xl border border-border-secondary p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg ${bg}`}>
          <Icon className={`w-4 h-4 ${accent}`} />
        </div>
        <div>
          <p className="text-sm text-text-secondary">{label}</p>
          <p className="text-xl font-semibold text-text-primary">{value}</p>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// TEACHERS MODULE
// ============================================================================

export function TeachersModule() {
  const { t, formatNumber, formatDate } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const search = useServerSearch('academics.teachers')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const listQuery = useSchoolStaffPages(schoolId, {
    search: search.search,
    role: role || undefined,
    employmentStatus: status || undefined,
  })
  const list = useMemo(() => listQuery.data?.pages.flatMap((p) => p.items) ?? [], [listQuery.data])
  // The stat cards describe the school, not the search: the same query
  // without search or filters (cached when none is applied).
  const allQuery = useSchoolStaffPages(schoolId)
  const staff = useMemo(() => allQuery.data?.pages.flatMap((p) => p.items) ?? [], [allQuery.data])
  const isLoading = allQuery.isLoading
  // While more staff are on the server the counts are a lower bound.
  const more = allQuery.hasNextPage ? '+' : ''
  const [selectedMember, setSelectedMember] = useState<any>(null)

  // Compute stats
  const totalStaff = staff.length
  const teachers = staff.filter((s) => s.role === 'teacher' || !s.role)
  const activeStaff = staff.filter(
    (s) => (s.employmentStatus || 'active') === 'active'
  )
  const uniqueRoles = [...new Set(staff.map((s) => s.role).filter(Boolean))]

  return (
    <div className="min-h-full">
      {/* Header — operating context, not a page title (breadcrumb says Teachers) */}
      <div className="border-b border-border-secondary bg-surface-secondary/50">
        <div className="px-6 py-5">
          <ContextBar
            divider={false}
            meta={
              <span>
                {formatDate(new Date(), {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            }
            description={
              <p className="text-sm text-text-secondary">
                {t('teachersModule.description')}
              </p>
            }
          />
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <StatCard
            icon={Users}
            label={t('teachersModule.stats.totalStaff')}
            value={isLoading ? '...' : `${formatNumber(totalStaff)}${more}`}
            accent="text-[rgb(var(--state-info-fg))]"
            bg="bg-[rgb(var(--state-info-bg)/0.18)]"
          />
          <StatCard
            icon={GraduationCap}
            label={t('teachersModule.stats.teachers')}
            value={isLoading ? '...' : `${formatNumber(teachers.length)}${more}`}
            accent="text-[rgb(var(--state-info-fg))]"
            bg="bg-[rgb(var(--state-info-bg)/0.18)]"
          />
          <StatCard
            icon={UserCheck}
            label={t('teachersModule.stats.active')}
            value={isLoading ? '...' : `${formatNumber(activeStaff.length)}${more}`}
            accent="text-[rgb(var(--state-success-fg))]"
            bg="bg-[rgb(var(--state-success-bg)/0.18)]"
          />
          <StatCard
            icon={Briefcase}
            label={t('teachersModule.stats.roles')}
            value={isLoading ? '...' : `${formatNumber(uniqueRoles.length)}${more}`}
            accent="text-[rgb(var(--state-warning-fg))]"
            bg="bg-[rgb(var(--state-warning-fg))]/10"
          />
        </div>

        {/* Staff Table */}
        <TeacherTable
          staff={list}
          isLoading={listQuery.isLoading}
          onSelect={setSelectedMember}
          serverPagination={{
            hasMore: !!listQuery.hasNextPage,
            isFetching: listQuery.isFetchingNextPage,
            onLoadMore: () => void listQuery.fetchNextPage(),
            error: listQuery.error ?? undefined,
            partial: lastPagePartial(listQuery.data),
          }}
          {...search.tableProps}
          role={role}
          onRoleChange={setRole}
          status={status}
          onStatusChange={setStatus}
        />
      </div>

      {/* Detail Drawer */}
      <TeacherDetailDrawer
        member={selectedMember}
        onClose={() => setSelectedMember(null)}
      />
    </div>
  )
}

export default TeachersModule
