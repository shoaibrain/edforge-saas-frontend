/**
 * "Needs your attention" (FE#1050, #1068): every setup problem only the
 * school can decide, as a guided to-do list. Each card says what is wrong and
 * why it matters, then gives the next step as a button that opens the exact
 * screen or field (a walk through every class it touches when there are
 * several). Blockers come first; a check the school may keep on purpose can be
 * left as is. "3 of 15 done" counts the problems fixed or left since the list
 * was last clear. The app never changes a class for the school.
 */
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarDays, CalendarOff, ChevronDown, ClipboardList, Clock, Percent, Receipt, UserPlus, UserX, Users, type LucideIcon } from 'lucide-react'
import { GroupedList, IconChip, InlineAlert, Meter, StatusBadge, cn } from '@edforge/ui'
import type { SetupAttention } from '@/services/setup-attention.service'
import { recordSeen, useLeftAsIs, useSeenProblems } from '@/lib/setup-attention-store'
import { attentionRows, type AttentionAction, type AttentionRow } from './attention'

type Text = { t: (key: string, values?: Record<string, unknown>) => string; n: (value: number) => string; date?: (iso: string) => string }

const ICON: Record<AttentionRow['kind'], LucideIcon> = {
  inactive_teacher: UserX,
  untimed_period: Clock,
  teacher_clash: Users,
  no_meetings: CalendarOff,
  no_teacher: UserPlus,
  no_days_off: CalendarDays,
  small_roster: UserPlus,
  tax_ids: Receipt,
  grading_unconfirmed: Percent,
  exam_not_ready: ClipboardList,
}

const LINK_BASE = 'inline-flex items-center justify-center rounded-lg text-sm font-medium transition-colors h-8 px-3 phone:h-11'
const PRIMARY = cn(LINK_BASE, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))]')
const QUIET = 'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--background-tertiary))] phone:min-h-11'

/** Opens a link inside the app; the href stays on the anchor for a new tab. */
function useGo() {
  const navigate = useNavigate()
  return (href: string) => (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
    e.preventDefault()
    const [to, query] = href.split('?')
    void navigate({ to, ...(query && { search: Object.fromEntries(new URLSearchParams(query)) }) } as never)
  }
}

function ActionLink({ action, primary }: { action: AttentionAction; primary?: boolean }) {
  const go = useGo()
  return (
    <a href={action.href} onClick={go(action.href)} className={primary ? PRIMARY : QUIET}>
      {action.label}
    </a>
  )
}

function ProblemCard({ row, text, onLeave }: { row: AttentionRow; text: Text; onLeave?: () => void }) {
  const { t, n } = text
  const [open, setOpen] = useState(false)
  const blocker = row.severity === 'blocker'
  const many = row.children.length > 1
  return (
    <li className="flex gap-3 px-4 py-3.5 phone-portrait:px-3.5" data-testid={`attention-${row.kind}`}>
      <IconChip icon={ICON[row.kind]} tone={blocker ? 'red' : 'gold'} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start gap-2">
          <h3 className="m-0 min-w-0 flex-1 text-base font-semibold leading-snug text-[rgb(var(--text-primary))] phone-portrait:text-phone-subhead">{row.title}</h3>
          {!blocker && (
            <StatusBadge tone="warning" size="sm" className="mt-0.5 flex-none phone-portrait:rounded-full">
              {t('setup.attention.schoolDecides')}
            </StatusBadge>
          )}
        </div>
        <p className="m-0 text-sm leading-snug text-[rgb(var(--text-secondary))] phone-portrait:text-phone-footnote">{row.detail}</p>
        <div className="flex flex-wrap items-center gap-2 pt-1.5">
          <ActionLink action={row.action} primary />
          {many && (
            <button type="button" className={QUIET} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {t(open ? 'setup.attention.hide' : 'setup.attention.show', { count: row.children.length, n: n(row.children.length) })}
              <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
            </button>
          )}
          {onLeave && (
            <button type="button" className={cn(QUIET, 'text-[rgb(var(--text-secondary))]')} onClick={onLeave}>
              {t('setup.attention.leave')}
            </button>
          )}
        </div>
        {many && open && (
          <ul className="m-0 mt-1 list-none divide-y divide-[rgb(var(--border-primary)/0.15)] rounded-lg border border-[rgb(var(--border-primary)/0.2)] p-0" aria-label={row.title}>
            {row.children.map((c) => (
              <li key={c.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{c.title}</span>
                  {c.subtitle && <span className="text-xs text-[rgb(var(--text-tertiary))]">{c.subtitle}</span>}
                </span>
                <span className="flex flex-wrap gap-1">
                  {c.actions.map((a) => (
                    <ActionLink key={a.href} action={a} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}

function Group({ header, footer, children }: { header: string; footer?: string; children: ReactNode }) {
  return (
    <GroupedList header={header} footer={footer} headingLevel={3}>
      {children}
    </GroupedList>
  )
}

export function NeedsAttention({ schoolId, attention, text }: { schoolId: string; attention: SetupAttention | null | undefined; text: Text }) {
  const { t, n } = text
  const go = useGo()
  const { left, leave, undo } = useLeftAsIs(schoolId)
  const seen = useSeenProblems(schoolId)
  const [showLeft, setShowLeft] = useState(false)
  const items = attention?.items
  const all = items ? attentionRows(items, t, n, text.date) : []
  const isLeft = (r: AttentionRow) => r.mayLeave && left.has(r.key)
  const open = all.filter((r) => !isLeft(r))
  const leftRows = all.filter(isLeft)
  const currentKeys = all.map((r) => r.key).join('\n')
  const openKeys = open.map((r) => r.key).join('\n')

  useEffect(() => {
    if (!items) return
    recordSeen(schoolId, currentKeys ? currentKeys.split('\n') : [], openKeys ? openKeys.split('\n') : [])
  }, [schoolId, items, currentKeys, openKeys])

  if (!attention) return null
  const unchecked = attention.unchecked.length > 0
  const total = new Set([...seen, ...all.map((r) => r.key)]).size
  const done = total - open.length
  if (all.length === 0 && seen.size === 0 && !unchecked) return null

  const blockers = open.filter((r) => r.severity === 'blocker')
  const checks = open.filter((r) => r.severity === 'check')
  const headingId = 'needs-attention-heading'
  return (
    <section className="flex flex-col gap-3" id="needs-attention" aria-labelledby={headingId}>
      <div className="flex flex-col gap-1.5 px-1">
        <h2 id={headingId} className="m-0 text-sm font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
          {t('setup.attention.header', { count: open.length, n: n(open.length) })}
        </h2>
        {total > 0 && (
          <div className="flex items-center gap-3">
            <Meter value={done} max={total} tone={open.length === 0 ? 'success' : 'academics'} size="sm" label={t('setup.attention.progress', { done: n(done), total: n(total) })} className="max-w-60 flex-1" />
            <span className="text-sm text-[rgb(var(--text-secondary))]">{t('setup.attention.progress', { done: n(done), total: n(total) })}</span>
          </div>
        )}
      </div>
      {open.length === 0 && total > 0 && (
        <InlineAlert variant="success" title={t('setup.attention.allDone')}>
          {t('setup.attention.allDoneBody')}
        </InlineAlert>
      )}
      {blockers.length > 0 && (
        <Group header={t('setup.attention.firstHeader')} footer={t('setup.attention.firstFooter')}>
          {blockers.map((row) => (
            <ProblemCard key={row.key} row={row} text={text} />
          ))}
        </Group>
      )}
      {checks.length > 0 && (
        <Group header={t('setup.attention.checkHeader')} footer={t('setup.attention.checkFooter')}>
          {checks.map((row) => (
            <ProblemCard key={row.key} row={row} text={text} onLeave={() => leave(row.key)} />
          ))}
        </Group>
      )}
      {leftRows.length > 0 && (
        <div className="px-1">
          <button type="button" className={QUIET} aria-expanded={showLeft} onClick={() => setShowLeft((v) => !v)}>
            {t('setup.attention.leftHeader', { count: leftRows.length, n: n(leftRows.length) })}
            <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform', showLeft && 'rotate-180')} />
          </button>
          {showLeft && (
            <ul className="m-0 mt-1 list-none p-0">
              {leftRows.map((row) => (
                <li key={row.key} className="flex flex-wrap items-center gap-2 px-2 py-1.5 text-sm text-[rgb(var(--text-secondary))]">
                  <span className="min-w-0 flex-1">{row.title}</span>
                  <a href={row.action.href} onClick={go(row.action.href)} className={QUIET}>
                    {t('setup.attention.open')}
                  </a>
                  <button type="button" className={QUIET} onClick={() => undo(row.key)}>
                    {t('setup.attention.undoLeave')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {unchecked && <InlineAlert variant="info">{t('setup.attention.unchecked')}</InlineAlert>}
    </section>
  )
}

