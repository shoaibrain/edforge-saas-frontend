/**
 * The profile's head: who they are, what they do, today and login, the
 * readiness strip (record · job · login · classrooms) and the actions. The
 * area tint says People; the actions stay teal.
 */
import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { jobKey, type PersonRow, type Readiness } from '../../lib/people'
import { LoginChip, TodayChip } from '../people-ui/parts'

const FACTS: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']

export function ProfileHeader({ row, actions, onFact }: { row: PersonRow; actions?: ReactNode; onFact?: (fact: keyof Readiness) => void }) {
  const { t } = useTranslation('people')
  const facts = FACTS.filter((k) => row.readiness[k] !== null)
  const job = [t(jobKey(row.staff.role), { defaultValue: row.staff.role }), row.staff.title].filter(Boolean).join(' · ')
  return (
    <header className="overflow-hidden rounded-2xl bg-[rgb(var(--area-people-soft)/0.45)]">
      <div className="flex flex-wrap items-start gap-4 px-6 pb-4 pt-5">
        <Avatar name={row.name || '?'} src={avatarUrl('staff', row.id)} size="xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{row.name}</h1>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">
            {job}
            <span className="ml-2 font-mono text-xs text-[rgb(var(--text-tertiary))]">{row.staff.staffUniqueId}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <TodayChip today={row.today} compact />
            <LoginChip login={row.login} />
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {facts.length > 0 && (
        <div className="border-t border-[rgb(var(--area-people-ink)/0.12)] bg-[rgb(var(--background-secondary)/0.55)] px-6 py-3">
          <ol className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label={t('profile.readiness', { ready: row.ready, of: row.readyOf })}>
            {facts.map((k) => {
              const done = !!row.readiness[k]
              const body = (
                <>
                  <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full', done ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--crayon-gold-ink))]')} aria-hidden="true">
                    {done && <Check className="h-4 w-4" strokeWidth={2.5} />}
                  </span>
                  <span className="flex flex-col leading-tight">
                    <b className={cn('text-sm font-semibold', done ? 'text-[rgb(var(--text-primary))]' : 'text-[rgb(var(--crayon-gold-ink))]')}>{t(`ready.fact.${k}`)}</b>
                    <span className="text-xs text-[rgb(var(--text-tertiary))]">{t(`profile.fact.${k}.${done ? 'done' : 'missing'}`)}</span>
                  </span>
                </>
              )
              return (
                <li key={k}>
                  {!done && onFact ? (
                    <button type="button" onClick={() => onFact(k)} className="flex items-center gap-2 rounded-lg text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
                      {body}
                    </button>
                  ) : (
                    <span className="flex items-center gap-2">{body}</span>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      )}
    </header>
  )
}
