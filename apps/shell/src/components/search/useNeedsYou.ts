/**
 * "Needs you" before typing, in sentences (approved search, before-typing):
 * leave requests waiting, classes that haven't taken attendance, and late
 * invoices. Each line shows only when its count is known and above zero and
 * this person may open what it counts; an unknown count says nothing.
 */
import { useMemo } from 'react'
import { CalendarX, ClipboardCheck, FileText, Receipt, ReceiptText, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermissionCheck } from '@edforge/abac'
import { figureValue, useApprovalsWaiting, useSectionsSummary } from '@edforge/api-client/hooks'
import { schoolToday } from '@edforge/date-utils'
import { useLateBills } from '@edforge/finance-services'
import type { V2Role } from '../../config/nav-v2'
import { useAttendanceMode } from '../../hooks/useAttendanceMode'
import { useClassesNotMarkedCount, useHomeAcademicYear, useTodayAttendance } from '../../hooks/useHomeData'
import { useSettings } from '../../lib/shell-context'
import { useAppStore } from '../../stores/app.store'
import { dayIn, useReceiptsToday } from '../../pages/v2/today/useReceiptsToday'
import { useWholeMoney } from '../home/phone/hooks'
import type { SearchHit } from './entries/types'

/** Up to three names in full; past that, the first two and how many more. */
function namesLine(names: readonly string[], and: (rest: number) => string, join: (a: string, b: string) => string): string {
  if (names.length <= 3) return names.length < 2 ? names.join('') : join(names.slice(0, -1).join(', '), names[names.length - 1]!)
  return join(names.slice(0, 2).join(', '), and(names.length - 2))
}

/** What waits for this person, and the job that only exists while something does. */
export function useNeedsYou(role: V2Role | null, enabled: boolean): { needs: SearchHit[]; jobs: SearchHit[] } {
  const { t } = useTranslation('nav')
  const { t: portal } = useTranslation('portal')
  const { t: today } = useTranslation('dashboard')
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
  // The count only reads what is already loaded, and not every page behind search loads it (Today's doesn't).
  const year = useHomeAcademicYear(on && leaders ? schoolId : null)
  const attendance = useTodayAttendance(on && leaders ? schoolId : null, year.data?.yearId)
  const unread = on && leaders && (year.isError || attendance.status === 'failed')
  const notMarked = useClassesNotMarkedCount(on && leaders ? schoolId : null, 'school', useAttendanceMode())
  const classes = useSectionsSummary(schoolId, { date: schoolToday(settings.timezone) }, { canRead: on && leaders && !!notMarked })
  const late = useLateBills(schoolId, { canRead: on && canBills })
  // Only the accountant's search is drawn with receipts to send.
  const dayOf = useMemo(() => dayIn(settings.timezone ?? undefined), [settings.timezone])
  const { unsent } = useReceiptsToday(schoolId ?? '', schoolToday(settings.timezone), dayOf, on && canBills && role === 'accountant')

  return useMemo(() => {
    const out: SearchHit[] = []
    const jobs: SearchHit[] = []
    if (!on) return { needs: out, jobs }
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
    } else if (unread) {
      out.push({ key: 'need:attendanceUnread', kind: 'page', title: today('phoneToday.attendanceUnavailable'), href: '/academics/classrooms', icon: ClipboardCheck })
    }
    if (role === 'accountant' && unsent) {
      const n = unsent.ids.length
      const href = '/home?receipts=send'
      jobs.push({ key: 'job:sendReceipts', kind: 'action', title: t('search.action.sendReceipts'), href, icon: Send })
      out.push({
        key: 'need:receipts',
        kind: 'page',
        title: portal('accountantToday.needReceipt', { count: n, n }),
        detail: t('search.needs.thisMorning', { amount: money(unsent.total) }),
        href,
        icon: Receipt,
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
    return { needs: out, jobs }
  }, [on, waiting.groups, notMarked, unread, classes.state, classes.data, late.count, late.amount, role, money, t, portal, today, unsent])
}
