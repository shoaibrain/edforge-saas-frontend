/**
 * One staff member at a glance, kept short: today, three figures, the set-up
 * strip, the one thing that needs doing, and Open full profile. Details live
 * on the profile.
 */
import { Check, Mail, Phone } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { Button, QuickLookPanel, cn } from '@edforge/ui'
import type { PersonRow, Readiness } from '../../lib/people'
import { ACTION_HUE, nextAction, type QuickAction } from './quick-action'
import { PersonCell, TodayChip } from '../people-ui/parts'
import { tonal } from '../people-ui/tones'

const FACTS: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']

function years(from: string, to: string): { y: number; m: number } {
  const a = new Date(`${from.slice(0, 10)}T00:00:00Z`)
  const b = new Date(`${to.slice(0, 10)}T00:00:00Z`)
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0)
  return { y: Math.floor(Math.max(0, months) / 12), m: Math.max(0, months) % 12 }
}

export function StaffQuickLook({ row, today, onClose, returnFocus, onOpen, onAction, onChangeStatus, canManage }: {
  row: PersonRow
  today: string
  onClose: () => void
  returnFocus: () => void
  onOpen: () => void
  onAction: (action: QuickAction) => void
  onChangeStatus?: () => void
  /** TenantAdmin or a lead of the school: may act on the person. */
  canManage: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const n = (v: number) => localDigits(v, i18n.language)
  const action = canManage ? nextAction(row) : undefined
  const tenure = row.staff.hireDate ? years(row.staff.hireDate, today) : null
  const facts = FACTS.filter((k) => row.readiness[k] !== null)
  const iconLink = cn('grid h-8 w-8 place-items-center rounded-lg text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]', 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]')
  return (
    <QuickLookPanel
      label={t('staffLook.label')}
      onClose={onClose}
      closeLabel={t('staffLook.close')}
      returnFocus={returnFocus}
      status={
        <span className="flex items-center">
          {row.staff.phone && (
            <a href={`tel:${row.staff.phone.replace(/\s+/g, '')}`} className={iconLink} aria-label={t('staffLook.call', { name: row.name })}>
              <Phone className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {row.staff.email && (
            <a href={`mailto:${row.staff.email}`} className={iconLink} aria-label={t('staffLook.email', { name: row.name })}>
              <Mail className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
        </span>
      }
      top={
        <>
          <PersonCell row={row} size="lg" />
          {row.today.kind !== 'working' && <span className="flex flex-wrap items-center gap-2"><TodayChip today={row.today} /></span>}
        </>
      }
      actions={
        <>
          <Button className="flex-1" onClick={onOpen}>{t('staffLook.openProfile')}</Button>
          {canManage && onChangeStatus && <Button variant="outline" onClick={onChangeStatus}>{t('staffLook.changeStatus')}</Button>}
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <Stat value={row.readiness.classrooms === null && row.teaching.classrooms.length === 0 ? '—' : n(row.teaching.classrooms.length)} label={t('staffLook.classrooms')} />
        <Stat value={row.teaching.periods === null ? '—' : n(row.teaching.periods)} label={t('staffLook.periods')} />
        <Stat
          value={tenure ? (tenure.y > 0 ? t('staffLook.years', { count: tenure.y, n: n(tenure.y) }) : t('staffLook.months', { count: tenure.m, n: n(tenure.m) })) : '—'}
          label={row.staff.hireDate ? t('staffLook.since', { date: format(row.staff.hireDate, 'monthDay') }) : t('staffLook.joined')}
        />
      </div>

      {row.readyOf > 0 && (
        <section aria-label={t('staffLook.setUp')}>
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('staffLook.setUpCount', { ready: row.ready, of: row.readyOf })}</h3>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            {facts.map((k) => {
              const done = row.readiness[k]
              return (
                <li key={k} className={cn('flex items-center gap-1.5 text-xs font-semibold', done ? 'text-[rgb(var(--crayon-teal-ink))]' : 'text-[rgb(var(--crayon-gold-ink))]')}>
                  <span className={cn('grid h-4 w-4 shrink-0 place-items-center rounded-full', done ? 'bg-[rgb(var(--crayon-teal-soft))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]')} aria-hidden="true">
                    {done && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span>{t(`ready.fact.${k}`)}</span>
                  <span className="sr-only">{done ? t('ready.done') : t('ready.missing')}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {action && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--crayon-gold-soft)/0.6)] py-2 pl-3 pr-2 text-sm text-[rgb(var(--text-primary))]">
          <span className="min-w-0">{t(`staffLook.todo.${action}`, { name: row.staff.firstName })}</span>
          <button type="button" className={tonal(ACTION_HUE[action])} onClick={() => onAction(action)}>{t(`staffLook.do.${action}`)}</button>
        </div>
      )}

      {row.waiting && (
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('staffLook.waiting', { dates: format(row.waiting.startDate, 'monthDay') })}
        </p>
      )}
    </QuickLookPanel>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-primary))] px-3 py-2.5">
      <b className="truncate text-xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{value}</b>
      <span className="text-xs leading-4 text-[rgb(var(--text-tertiary))]">{label}</span>
    </div>
  )
}
