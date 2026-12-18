/**
 * Who is on EdForge right now (P3, R-64): the faces of the people online
 * with a slow live ring, and how many. Everyone reads it; a colleague's line
 * says "colleagues" and how many were on earlier today, never a time. Offline,
 * the line says when that was. The design's hour-by-hour bars (leaders) wait
 * on a per-hour presence history the server does not keep.
 */
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits } from '@edforge/date-utils'
import { cn, useIsPhone, useOnlineStatus } from '@edforge/ui'
import type { PersonRow } from '../../lib/people'
import { StaffAvatar } from '../people-ui/StaffAvatar'

export function WhoIsOn({ online, asOf, leader, earlier }: { online: readonly PersonRow[]; asOf: number | null; leader: boolean; earlier: number }) {
  const { t, i18n } = useTranslation('people')
  const phone = useIsPhone()
  const connected = useOnlineStatus()
  const n = online.length
  const fit = phone ? 5 : 7
  const shown = online.slice(0, fit)
  const num = localDigits(n, i18n.language)
  const line = !connected
    ? t('staffDir.strip.asOf', { count: n, n: num, time: asOf ? formatSchoolTime(new Date(asOf), { language: i18n.language }) : '' })
    : n > 0
      ? t(leader ? 'staffDir.strip.now' : 'staffDir.strip.nowColleagues', { count: n, n: num })
      : t('staffDir.strip.nobody')
  const sub = !leader && connected && earlier > 0 ? t('staffDir.strip.earlier', { count: earlier, n: localDigits(earlier, i18n.language) }) : null
  return (
    <section
      aria-label={t('staffDir.strip.label')}
      className={cn(
        'flex max-w-full items-center gap-3.5 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] py-3.5 pl-4.5 pr-6 phone:w-auto phone:flex-col phone:items-start phone:gap-2.5 phone:pr-3.5',
        leader ? 'w-full' : 'w-fit',
      )}
    >
      {shown.length > 0 && (
        <span className="flex flex-none items-center -space-x-2" aria-hidden="true">
          {shown.map((r) => (
            <span key={r.id} className="relative rounded-full border-2 border-[rgb(var(--background-secondary))]">
              <StaffAvatar decorative name={r.name || '?'} size="md" staffId={r.id} photoUrl={r.staff.photoUrl} />
              <i className="pointer-events-none absolute -inset-0.5 block rounded-full border-2 border-[rgb(var(--state-success-border))] motion-safe:animate-[pulse_3s_ease-in-out_infinite]" />
            </span>
          ))}
          {n > fit && (
            <span className="grid h-10 min-w-10 place-items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2 text-xs font-semibold text-[rgb(var(--text-secondary))]">
              +{localDigits(n - fit, i18n.language)}
            </span>
          )}
        </span>
      )}
      <div className="min-w-0">
        <p className="title-2 m-0 flex min-w-0 items-center gap-2 text-[rgb(var(--text-primary))]" role="status">
          {connected && n > 0 && <i aria-hidden="true" className="block h-2 w-2 flex-none rounded-full bg-[rgb(var(--state-success-border))] motion-safe:animate-pulse" />}
          {line}
          {n > fit && <span className="sr-only">{t('staffDir.strip.more', { n: localDigits(n - fit, i18n.language) })}</span>}
        </p>
        {sub && <p className="m-0 mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{sub}</p>}
      </div>
    </section>
  )
}
