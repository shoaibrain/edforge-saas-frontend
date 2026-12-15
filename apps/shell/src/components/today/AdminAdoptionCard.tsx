import { Link } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { presenceBandOf, type PresenceSummaryItem } from '@edforge/ui'
import { schoolsWithRole } from '@/lib/school-roles'
import { useAuthStore } from '@/stores/auth.store'

export interface AdminAdoptionCardProps {
  totalStaff: number
  summaryItems: readonly PresenceSummaryItem[]
}

export function AdminAdoptionCard({ totalStaff, summaryItems }: AdminAdoptionCardProps) {
  const { t } = useTranslation('settings')
  const user = useAuthStore((s) => s.user)
  const isLeader = !!user && (user.globalRole === 'TenantAdmin' || schoolsWithRole(user, 'Principal').length > 0)
  if (!isLeader || totalStaff <= 0) return null

  const openedThisWeek = summaryItems.filter((item) => {
    const band = presenceBandOf(item)
    return band === 'today' || band === 'week'
  }).length

  return (
    <section
      aria-label={t('preferences.page.todayPresence.adoptionTitle', { opened: openedThisWeek, total: totalStaff })}
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] px-4 py-3"
    >
      <span className="text-sm font-medium text-[rgb(var(--text-primary))]">
        {t('preferences.page.todayPresence.adoptionTitle', { opened: openedThisWeek, total: totalStaff })}
      </span>
      <Link
        to="/settings/organization/access"
        className="text-sm font-medium text-[rgb(var(--action-secondary-fg))] underline-offset-4 hover:underline"
      >
        {t('preferences.page.todayPresence.adoptionCta')}
      </Link>
    </section>
  )
}
