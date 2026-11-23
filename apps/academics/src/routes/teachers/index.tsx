/**
 * Teachers / Faculty Directory Module
 *
 * The school's teachers: the staff directory People → Staff reads
 * (`GET /staff?schoolId=`), filtered to role `teacher`, with a profile drawer.
 * Total Staff and Active come from `GET /staff/summary`. Teachers counts the
 * teacher list and Roles the whole list; neither has a summary field.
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
import { useSchoolStaffPages, useStaffSummary } from '../../hooks/useStaff'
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
  const [status, setStatus] = useState('')
  const listQuery = useSchoolStaffPages(schoolId, {
    role: 'teacher',
    search: search.search,
    employmentStatus: status || undefined,
  })
  const list = useMemo(() => listQuery.data?.pages.flatMap((p) => p.items) ?? [], [listQuery.data])
  // The cards describe the school, not the search: without search or status
  // the teacher query is the table's own cache entry.
  const teachersQuery = useSchoolStaffPages(schoolId, { role: 'teacher' })
  const teachers = useMemo(() => teachersQuery.data?.pages.flatMap((p) => p.items) ?? [], [teachersQuery.data])
  const allQuery = useSchoolStaffPages(schoolId)
  const staff = useMemo(() => allQuery.data?.pages.flatMap((p) => p.items) ?? [], [allQuery.data])
  const summaryQuery = useStaffSummary(schoolId)
  const summary = summaryQuery.data
  const [selectedMember, setSelectedMember] = useState<any>(null)

  const uniqueRoles = [...new Set(staff.map((s) => s.role).filter(Boolean))]
  // While more staff are on the server a loaded-list count is a lower bound.
  const listCount = (query: typeof allQuery, count: number) =>
    query.isLoading ? '...' : `${formatNumber(count)}${query.hasNextPage ? '+' : ''}`
  const summaryCount = (count: number | undefined) =>
    count !== undefined ? formatNumber(count) : summaryQuery.isLoading ? '...' : '—'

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
            value={summaryCount(summary?.total)}
            accent="text-[rgb(var(--state-info-fg))]"
            bg="bg-[rgb(var(--state-info-bg)/0.18)]"
          />
          <StatCard
            icon={GraduationCap}
            label={t('teachersModule.stats.teachers')}
            value={listCount(teachersQuery, teachers.length)}
            accent="text-[rgb(var(--state-info-fg))]"
            bg="bg-[rgb(var(--state-info-bg)/0.18)]"
          />
          <StatCard
            icon={UserCheck}
            label={t('teachersModule.stats.active')}
            value={summaryCount(summary?.byEmploymentStatus.active)}
            accent="text-[rgb(var(--state-success-fg))]"
            bg="bg-[rgb(var(--state-success-bg)/0.18)]"
          />
          <StatCard
            icon={Briefcase}
            label={t('teachersModule.stats.roles')}
            value={listCount(allQuery, uniqueRoles.length)}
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
