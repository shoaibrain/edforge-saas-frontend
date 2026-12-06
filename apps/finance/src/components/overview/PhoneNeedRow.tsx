/**
 * One Needs-you line on the phone, upright and on its side (S3-09, board F1):
 * late more than the one threshold (`NEEDS_YOU_LATE_DAYS`), drafts not issued
 * yet, and accounts with an invoice due this week. Counted accounts open
 * Accounts (it has no late or due-soon filter yet, edforge B18); counted
 * invoices open Invoices on the chip that lists them, in the same year.
 */
import { useNavigate } from '@tanstack/react-router'
import { CalendarClock, Coins, FileText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { ListRow, encodeFilters } from '@edforge/ui'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import type { PhoneNeed } from './needs-you'

export function PhoneNeedRow({ need, year }: { need: PhoneNeed; year?: string }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.portrait.${key}`, vals(o))
  const late = need.id === 'late30'
  if (need.accounts) {
    return (
      <ListRow
        title={k(late ? 'late30Accounts' : 'dueWeekAccounts', { count: need.count })}
        icon={late ? Coins : CalendarClock}
        iconTone={late ? 'red' : 'orange'}
        truncate
        href="/finance/accounts"
        onPress={() => void navigate({ to: '/accounts' })}
      />
    )
  }
  const filters = encodeFilters({ status: [late ? 'over30' : 'draft'] })
  const inYear = year ? { year } : {}
  return (
    <ListRow
      title={k(need.id, { count: need.count })}
      icon={late ? Coins : FileText}
      iconTone={late ? 'red' : 'blue'}
      truncate
      href={`/finance/invoices?${year ? `year=${encodeURIComponent(year)}&` : ''}filters=${filters}`}
      onPress={() => void navigate({ to: '/invoices', search: { ...inYear, filters } as never })}
    />
  )
}
