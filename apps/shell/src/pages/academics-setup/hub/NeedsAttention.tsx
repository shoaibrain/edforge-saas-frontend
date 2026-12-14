/**
 * "Needs your attention" (FE#1050): every setup problem only the school can
 * decide, worst first. Each row says what is wrong and why it matters; a row
 * one screen fixes opens it, a row with several classrooms opens to the list,
 * each classroom linking to the screen that fixes it.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarDays, CalendarOff, ChevronDown, ClipboardList, Clock, Percent, Receipt, UserPlus, UserX, Users, type LucideIcon } from 'lucide-react'
import { GroupedList, IconChip, InlineAlert, ListRow, StatusBadge, cn } from '@edforge/ui'
import type { SetupAttention } from '@/services/setup-attention.service'
import { attentionRows, type AttentionRow } from './attention'

type Text = { t: (key: string, values?: Record<string, unknown>) => string; n: (value: number) => string; date?: (iso: string) => string }

const ICON: Record<AttentionRow['kind'], LucideIcon> = {
  inactive_teacher: UserX,
  untimed_period: Clock,
  teacher_clash: Users,
  no_meetings: CalendarOff,
  no_days_off: CalendarDays,
  small_roster: UserPlus,
  tax_ids: Receipt,
  grading_unconfirmed: Percent,
  exam_not_ready: ClipboardList,
}

function ProblemRow({ row, text }: { row: AttentionRow; text: Text }) {
  const { t, n } = text
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const opens = row.children.length > 0
  const go = (href: string) => void navigate({ to: href })
  const blocker = row.severity === 'blocker'
  const press = () => (opens ? setOpen((v) => !v) : row.href && go(row.href))
  return (
    <li className="flex flex-col" data-testid={`attention-${row.kind}`}>
      <button
        type="button"
        onClick={press}
        aria-expanded={opens ? open : undefined}
        className="flex w-full items-start gap-3 px-4 py-3 text-start text-[rgb(var(--text-primary))] phone-portrait:px-3.5"
      >
        <IconChip icon={ICON[row.kind]} tone={blocker ? 'red' : 'gold'} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base font-semibold leading-snug phone-portrait:text-phone-subhead">{row.title}</span>
          <span className="text-sm leading-snug text-[rgb(var(--text-secondary))] phone-portrait:text-phone-footnote">{row.detail}</span>
          {opens && (
            <span className="pt-1 text-sm font-medium text-[rgb(var(--tint-ink))] phone-portrait:text-phone-footnote">
              {t(open ? 'setup.attention.hide' : 'setup.attention.show', { count: row.children.length, n: n(row.children.length) })}
            </span>
          )}
        </span>
        <StatusBadge tone={blocker ? 'danger' : 'warning'} size="sm" className="mt-0.5 flex-none phone-portrait:rounded-full">
          {t(blocker ? 'setup.attention.fix' : 'setup.attention.check')}
        </StatusBadge>
        {opens && <ChevronDown aria-hidden="true" className={cn('mt-0.5 h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))] transition-transform', open && 'rotate-180')} />}
      </button>
      {opens && open && (
        <ul className="m-0 list-none border-t border-[rgb(var(--border-primary)/0.15)] p-0 ps-11">
          {row.href && (
            <ListRow title={t('setup.attention.openBells')} href={row.href} onPress={() => go(row.href!)} />
          )}
          {row.children.map((c) => (
            <ListRow key={c.key} title={c.title} subtitle={c.subtitle} href={c.href} onPress={() => go(c.href)} />
          ))}
        </ul>
      )}
    </li>
  )
}

export function NeedsAttention({ attention, text }: { attention: SetupAttention | null | undefined; text: Text }) {
  const { t, n } = text
  if (!attention) return null
  const rows = attentionRows(attention.items, t, n, text.date)
  const unchecked = attention.unchecked.length > 0
  if (rows.length === 0 && !unchecked) return null
  return (
    <div className="flex flex-col gap-2" id="needs-attention">
      {rows.length > 0 && (
        <GroupedList header={t('setup.attention.header', { count: rows.length, n: n(rows.length) })} footer={t('setup.attention.footer')}>
          {rows.map((row) => (
            <ProblemRow key={row.key} row={row} text={text} />
          ))}
        </GroupedList>
      )}
      {unchecked && <InlineAlert variant="info">{t('setup.attention.unchecked')}</InlineAlert>}
    </div>
  )
}
