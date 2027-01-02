/**
 * A boarder missing at night, first on Today for the residence head and the
 * school's leaders, and the leaders' two bus alerts (design 2.0.17). They can't
 * be dismissed, and a check that can't be made says so, never that everyone is in.
 */
import { useId, type ReactNode } from 'react'
import { CircleAlert, RefreshCw } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar, buttonVariants, cn, useOnlineStatus } from '@edforge/ui'
import type { BusCheckItem } from '../../pages/v2/today/model/bus-check'
import type { NightCheck } from '../../pages/v2/today/useNightCheck'

const attendance = (residenceId: string, night: string) => `/people/residence/night-attendance?residence=${encodeURIComponent(residenceId)}&night=${night}`

const button = (variant: 'filled' | 'tonal') => cn(
  buttonVariants({ variant: variant === 'filled' ? 'filled' : 'plain' }),
  'h-auto min-h-10 justify-center py-1.5 text-center no-underline whitespace-normal touch:min-h-11',
  variant === 'filled' ? 'touch:text-base phone:text-base' : 'rounded-full bg-tint-soft text-tint-ink touch:text-phone-subhead touch:leading-[1.45] phone:text-phone-subhead phone:leading-[1.45]',
)

export function NightCard({ night, buses = [], busHref, className }: { night: NightCheck; buses?: readonly BusCheckItem[]; busHref?: string; className?: string }) {
  const { t, i18n } = useTranslation('dashboard')
  const online = useOnlineStatus()
  // Only a failed, stale or offline read is a failure. A read still on its way says it is checking.
  const unchecked = night.on && (!online || !!night.retry)
  const checking = night.on && !unchecked && !night.settled
  const missing = night.on ? night.missing : []
  const notTaken = night.on ? night.notTaken : []
  if (!missing.length && !notTaken.length && !buses.length && !unchecked && !checking) return null

  const day = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(i18n.language, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
  const which = (date: string) => (date === night.today ? 'Tonight' : date === night.lastNight ? 'LastNight' : 'Older')
  const open = (date: string) => t(`todayPage.missingBoarders.open${which(date)}`, { day: day(date, { weekday: 'long' }) })

  const count = missing.reduce((n, g) => n + g.students.length, 0)
  const nights = new Set(missing.map((g) => g.night))
  const marked = nights.size === 1 ? which(missing[0].night) : 'Mixed'
  const first = missing[0]?.students[0]
  const firstName = first?.name?.split(' ')[0]
  const oneFilled = missing.length === 1

  return (
    <div className={cn('flex flex-col gap-5', className)}>
      {count > 0 && (
        <Card tone="danger" title={count === 1 ? t('todayPage.missingBoarders.one', { name: first?.name ?? t('todayPage.missingBoarders.unnamed') }) : t('todayPage.missingBoarders.many', { count })}>
          <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">
            {t(`todayPage.missingBoarders.marked${marked}`, { day: day(missing[0].night, { weekday: 'long', month: 'short', day: 'numeric' }) })}{' '}
            {count === 1 && firstName ? t('todayPage.missingBoarders.staysOne', { name: firstName }) : t('todayPage.missingBoarders.staysEach')}
          </p>
          {missing.map((group) => (
            <Block key={group.residenceId}>
              <div className="flex flex-wrap gap-x-7 gap-y-3 phone:flex-col">
                {group.students.map((s) => (
                  <div key={s.studentId} className="flex items-center gap-3" data-clarity-mask="true">
                    <Avatar name={s.name ?? t('todayPage.missingBoarders.unnamed')} personKind="student" aria-hidden="true" />
                    <span>
                      <span className="block text-phone-subhead font-semibold leading-5">{s.name ?? t('todayPage.missingBoarders.unnamed')}</span>
                      <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{group.residenceName}</span>
                    </span>
                  </div>
                ))}
              </div>
              <a
                className={button(oneFilled ? 'filled' : 'tonal')}
                href={attendance(group.residenceId, group.night)}
                {...(!oneFilled && { 'aria-label': `${open(group.night)}, ${group.residenceName}` })}
              >
                {open(group.night)}
              </a>
            </Block>
          ))}
        </Card>
      )}
      {buses.map((b, i) => (
        <Card key={b.key} tone="danger" title={b.title}>
          <Block flush>
            <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{b.sub}</p>
            {busHref && <a className={button(!count && i === 0 ? 'filled' : 'tonal')} href={busHref}>Open trips</a>}
          </Block>
        </Card>
      ))}
      {notTaken.map((r) => (
        <Card key={r.residenceId} tone="warning" title={t('todayPage.missingBoarders.noneTitle', { residence: r.residenceName })}>
          <Block flush>
            <p className="m-0 mt-1 text-sm text-[rgb(var(--text-secondary))]">{t('todayPage.missingBoarders.noneBody', { count: r.residents })}</p>
            <a
              className={button(count || buses.length || notTaken.length > 1 ? 'tonal' : 'filled')}
              href={attendance(r.residenceId, night.lastNight)}
              {...(notTaken.length > 1 && { 'aria-label': `${open(night.lastNight)}, ${r.residenceName}` })}
            >
              {open(night.lastNight)}
            </a>
          </Block>
        </Card>
      ))}
      {checking && (
        <p role="status" className="m-0 flex items-center gap-3 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-sm text-[rgb(var(--text-secondary))]">
          <RefreshCw aria-hidden="true" className="h-5 w-5 shrink-0" />
          {t('todayPage.missingBoarders.checking')}
        </p>
      )}
      {unchecked && (
        <section role="alert" className="flex flex-wrap items-start gap-3 rounded-2xl border-[0.5px] border-[rgb(var(--separator))] bg-[rgb(var(--background-secondary))] px-4 py-3.5">
          <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[rgb(var(--text-secondary))]" />
          <p className="m-0 min-w-0 flex-[1_1_16rem] text-sm leading-[1.45] text-[rgb(var(--text-primary))]">
            <b className="block font-semibold">{t('todayPage.missingBoarders.uncheckedTitle')}</b>
            {t('todayPage.missingBoarders.uncheckedBody')}
          </p>
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" className={cn(buttonVariants({ variant: 'plain' }), 'gap-2 leading-[1.45] [&_svg]:size-5')} onClick={() => night.retry?.()}>
              <RefreshCw aria-hidden="true" />
              {t('todayPage.missingBoarders.retry')}
            </button>
            <a className={cn(button('tonal'), 'leading-[1.45] phone:leading-[1.35] touch:leading-[1.35]')} href="/people/residence/night-attendance">
              {t('todayPage.missingBoarders.openLastNight')}
            </a>
          </span>
        </section>
      )}
    </div>
  )
}

function Card({ tone, title, children }: { tone: 'danger' | 'warning'; title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section
      role="alert"
      aria-labelledby={id}
      className={cn('rounded-2xl border bg-[rgb(var(--background-secondary))] px-4.5 pb-4.5 pt-4 shadow-raised dark:shadow-none', tone === 'danger' ? 'border-[rgb(var(--state-danger-fg))]' : 'border-[rgb(var(--state-warning-fg))]')}
    >
      <h2 id={id} className={cn('m-0 flex items-start gap-2.5 text-xl font-semibold leading-6.5', tone === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--state-warning-fg))]')}>
        <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <span data-clarity-mask="true">{title}</span>
      </h2>
      {children}
    </section>
  )
}

/** One residence's rows and its button: side by side, stacked on a phone. */
function Block({ flush, children }: { flush?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3 phone:flex-col phone:items-stretch [&+&]:border-t [&+&]:border-[rgb(var(--separator))] [&+&]:pt-3.5', !flush && 'mt-3.5')}>
      {children}
    </div>
  )
}
