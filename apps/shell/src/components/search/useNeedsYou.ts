/**
 * "Needs you" before typing, in sentences (approved search, before-typing):
 * leave requests waiting, classes that haven't taken attendance, and late
 * invoices. Each line shows only when its count is known and above zero and
 * this person may open what it counts; an unknown count says nothing.
 */
import { useMemo } from 'react'
import { CalendarX, ClipboardCheck, FileText, ReceiptText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { figureValue, useApprovalsWaiting, useSectionsSummary } from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { useLateBills } from '@edforge/finance-services'
import type { V2Role } from '../../config/nav-v2'
import { useAttendanceMode } from '../../hooks/useAttendanceMode'
import { useClassesNotMarkedCount } from '../../hooks/useHomeData'
import { useSettings } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'
import { useWholeMoney } from '../home/phone/hooks'
import type { SearchHit } from './entries/types'

/** Up to three names in full; past that, the first two and how many more. */
function namesLine(names: readonly string[], and: (rest: number) => string, join: (a: string, b: string) => string): string {
  if (names.length <= 3) return names.length < 2 ? names.join('') : join(names.slice(0, -1).join(', '), names[names.length - 1]!)
  return join(names.slice(0, 2).join(', '), and(names.length - 2))
}

export function useNeedsYou(role: V2Role | null, enabled: boolean): SearchHit[] {
  const { t } = useTranslation('nav')
  const check = usePermissionCheck()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useSettings()
  const money = useWholeMoney()
  const on = enabled && !!role && !!schoolId
  const leaders = role === 'admin' || role === 'principal' || role === 'vice-principal'
  const office = role === 'admin' || role === 'accountant'
  const canBills = office && check({ action: 'view', resource: 'billing', schoolId: schoolId ?? undefined })
  const waiting = useApprovalsWaiting(schoolId, { money: false, canRead: on && leaders })
  // The count is the dock's and Today's; the summary only names the classes, and only when it names the same ones.
  const notMarked = useClassesNotMarkedCount(on && leaders ? schoolId : null, 'school', useAttendanceMode())
  const classes = useSectionsSummary(schoolId, { date: schoolToday(settings.timezone) }, { canRead: on && leaders && !!notMarked })
  const late = useLateBills(schoolId, { canRead: on && canBills })

  return useMemo(() => {
    if (!on) return []
    const out: SearchHit[] = []
    const staff = waiting.groups.staffLeave && figureValue(waiting.groups.staffLeave)
    const students = waiting.groups.studentLeave && figureValue(waiting.groups.studentLeave)
    if (typeof staff === 'number' && typeof students === 'number' && staff + students > 0) {
      out.push({
        key: 'need:leave',
        kind: 'page',
        title: t('search.needs.leave', { count: staff + students }),
        detail: t('search.needs.leaveWho', { staff, students }),
        href: '/people/leave',
        icon: CalendarX,
      })
    }
    if (notMarked && notMarked > 0) {
      const open = classes.state === 'ready' && classes.data ? classes.data.items.filter((c) => c.attendance.state === 'not_started' || c.attendance.state === 'in_progress') : []
      const names = open.map((c) => c.sectionName).filter((n): n is string => !!n)
      out.push({
        key: 'need:classesNotMarked',
        kind: 'page',
        title: t('search.needs.classes', { count: notMarked, n: notMarked }),
        detail: names.length === notMarked ? namesLine(names, (rest) => t('search.needs.andMore', { count: rest }), (a, b) => t('search.needs.and', { a, b })) : undefined,
        href: '/academics/classrooms',
        icon: ClipboardCheck,
      })
    }
    const count = figureValue(late.count)
    const owed = figureValue(late.amount)
    if (count !== undefined && owed !== undefined && count > 0) {
      out.push({
        key: 'need:lateInvoices',
        kind: 'page',
        title: t('search.needs.lateInvoices', { count }),
        detail: role === 'admin' ? t('search.needs.inFinance', { amount: money(owed) }) : money(owed),
        href: '/finance/invoices',
        icon: role === 'admin' ? ReceiptText : FileText,
      })
    }
    return out
  }, [on, waiting.groups, notMarked, classes.state, classes.data, late.count, late.amount, role, money, t])
}
