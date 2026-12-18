/**
 * The two lists under the phone's Today cards (#756 §6.1, boards T1 to T4).
 * Needs you: one line each, a crayon chip, ending in an ellipsis (T-4); left
 * out when nothing needs the person, and a skeleton until every source has
 * answered so it renders once. The day list: a time column, a title and a
 * line under it, and a pill or an amount; a row whose time has passed is
 * struck through.
 */
import { BookOpen, CalendarDays, CircleAlert, ClipboardCheck, FileText, KeyRound, ListChecks, Presentation, RefreshCw, TriangleAlert, UserX, type LucideIcon } from 'lucide-react'
import { approvalsInboxKeys } from '@edforge/api-client/school-life'
import { GroupedList, GroupedListSkeleton, ListRow, StatusBadge, type CrayonHue, type StatusTone } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { NeedRow } from '../../../lib/today-cards'
import { ATTENDANCE_BOARD_HREF, DRAFT_INVOICES_HREF, classAttendanceHref } from '../../../lib/today-moments'
import { queryClient } from '../../../lib/query-client'
import { cn } from '../../../lib/utils'
import { useGo, useNum } from './hooks'

const heading = 'm-0 px-4 pb-2 text-xl font-bold leading-tight tracking-[-0.01em] text-[rgb(var(--text-primary))]'

export interface NeedView {
  key: string
  text: string
  icon: LucideIcon
  tone: CrayonHue
  href: string
  /** A row that has no place to go but to ask again (a read that failed). */
  retry?: () => void
}

export function useNeedView(): (row: NeedRow) => NeedView | null {
  const { t } = useTranslation('dashboard')
  const num = useNum()
  return (row) => {
    switch (row.id) {
      case 'studentLeave':
        return { key: 'studentLeave', text: t('phoneToday.needs.studentLeave', { count: row.count, n: num(row.count) }), icon: CalendarDays, tone: 'blue', href: '/academics/leave' }
      case 'guardianForms':
        return { key: 'guardianForms', text: t('phoneToday.needs.guardianForms', { count: row.count, n: num(row.count) }), icon: ClipboardCheck, tone: 'violet', href: '/academics/forms' }
      case 'inboxUnavailable':
        return {
          key: 'inboxUnavailable',
          text: t('phoneToday.needs.inboxUnavailable', { what: row.kinds.map((k) => t(`phoneToday.needs.kinds.${k}`, { defaultValue: k })).join(', ') }),
          icon: RefreshCw,
          tone: 'orange',
          href: '',
          retry: () => void queryClient.invalidateQueries({ queryKey: approvalsInboxKeys.all }),
        }
      case 'setup':
        return {
          key: 'setup',
          text: t('phoneToday.needs.setup', { done: num(row.done), total: num(row.total) }),
          icon: ListChecks,
          tone: 'teal',
          href: row.href,
        }
      case 'setupProblems':
        return {
          key: 'setupProblems',
          text: t('phoneToday.needs.setupProblems', { count: row.count, n: num(row.count) }),
          icon: TriangleAlert,
          tone: 'red',
          href: '/academics/setup',
        }
      case 'classes':
        return {
          key: 'classes',
          text: t('phoneToday.needs.classes', { count: row.count, n: num(row.count) }),
          icon: Presentation,
          tone: 'violet',
          // A teacher's own classes are in their Classes list; a leader's on the attendance board.
          href: row.mine ? '/academics/classrooms' : ATTENDANCE_BOARD_HREF,
        }
      case 'classAttendance':
        return { key: `class:${row.sectionId}`, text: t('phoneToday.needs.classAttendance', { name: row.name }), icon: ClipboardCheck, tone: 'teal', href: classAttendanceHref(row.sectionId) }
      case 'signIns':
        return { key: 'signIns', text: t('phoneToday.needs.signIns', { count: row.count, n: num(row.count) }), icon: KeyRound, tone: 'orange', href: '/people' }
      case 'staffNotSignedIn':
        return { key: 'staffNotSignedIn', text: t('phoneToday.needs.staffNotSignedIn', { count: row.count, n: num(row.count) }), icon: UserX, tone: 'orange', href: '/people' }
      case 'examResults':
        return { key: 'examResults', text: t('phoneToday.needs.examsReady', { count: row.count, n: num(row.count) }), icon: ClipboardCheck, tone: 'violet', href: '/academics/exams' }
      case 'noClasswork':
        return {
          key: 'noClasswork',
          text: t(row.mine ? 'phoneToday.needs.noClassworkMine' : 'phoneToday.needs.noClasswork', { count: row.count, n: num(row.count) }),
          icon: BookOpen,
          tone: 'blue',
          href: '/academics/classrooms',
        }
      case 'draftInvoices':
        return { key: 'draftInvoices', text: t('phoneToday.needs.draftInvoices', { count: row.count, n: num(row.count) }), icon: FileText, tone: 'blue', href: DRAFT_INVOICES_HREF }
      case 'overdueAccounts':
        return { key: 'overdueAccounts', text: t('phoneToday.needs.overdueAccounts', { count: row.count, n: num(row.count) }), icon: CircleAlert, tone: 'red', href: '/finance/accounts' }
      case 'marksLeft':
        return {
          key: 'marksLeft',
          text: t('phoneToday.needs.marksLeft', { exam: row.exam, count: row.left, n: num(row.left) }),
          icon: ClipboardCheck,
          tone: 'blue',
          href: `/academics/exams/${row.examId}?tab=marks`,
        }
    }
  }
}

/** "Needs you": null rows while a source is still answering. */
export function NeedsYou({ rows }: { rows: NeedRow[] | null }) {
  const { t } = useTranslation('dashboard')
  const go = useGo()
  const view = useNeedView()
  const title = t('phoneToday.needs.title')
  if (rows === null) {
    return (
      <div className="mt-4.5 flex flex-col">
        <p aria-hidden="true" className={heading}>{title}</p>
        <GroupedListSkeleton label={t('phoneToday.needs.loading')} className="px-4" />
      </div>
    )
  }
  const shown = rows.flatMap((row) => {
    const v = view(row)
    return v ? [v] : []
  })
  if (shown.length === 0) return null
  return (
    <div className="mt-4.5 flex flex-col">
      <h2 className={heading}>{title}</h2>
      <div className="px-4">
        <GroupedList aria-label={title}>
          {shown.map((v) => (
            <ListRow key={v.key} title={v.text} icon={v.icon} iconTone={v.tone} truncate {...(v.retry ? { onPress: v.retry } : { href: v.href, onPress: go(v.href) })} />
          ))}
        </GroupedList>
      </div>
    </div>
  )
}

export interface DayItem {
  key: string
  /** The time column, already in the UI language's digits: "10:45". */
  when: string
  title: string
  sub?: string
  /** A status pill… */
  pill?: { tone: StatusTone; label: string }
  /** …or a plain amount. */
  amount?: string
  /** Its time has passed: struck through. */
  done?: boolean
  /** Where the wide Today's row opens (the phone's day list is not a link). */
  href?: string
}

/** The list under Needs you: a teacher's day, an accountant's latest payments. */
export function DayList({ title, items }: { title: string; items: DayItem[] }) {
  if (items.length === 0) return null
  return (
    <div className="mt-6 flex flex-col">
      <h2 className={heading}>{title}</h2>
      <div className="px-4">
        <GroupedList aria-label={title}>
          {items.map((item) => (
            <li key={item.key} className="flex min-h-14 items-center gap-3 px-3.5 py-2 text-[rgb(var(--text-primary))]">
              <span className="w-15.5 flex-none text-phone-footnote font-semibold tabular-nums text-[rgb(var(--text-secondary))]">{item.when}</span>
              <span className="min-w-0 flex-1">
                <span className={cn('block text-phone-subhead', item.done && 'text-[rgb(var(--text-tertiary))] line-through')}>{item.title}</span>
                {item.sub && <span className="mt-px block truncate text-phone-footnote text-[rgb(var(--text-tertiary))]">{item.sub}</span>}
              </span>
              {item.pill && (
                <StatusBadge tone={item.pill.tone} size="sm" className="flex-none rounded-full px-2.25 py-1 font-semibold">
                  {item.pill.label}
                </StatusBadge>
              )}
              {item.amount && <span className="flex-none text-phone-subhead font-semibold tabular-nums">{item.amount}</span>}
            </li>
          ))}
        </GroupedList>
      </div>
    </div>
  )
}
