/**
 * The Staff list's cells (the Staff ListSpec's values, #790 S8-03): the
 * person with a red line when something is missing, classrooms and students,
 * set up, and login with how long ago the invite went.
 */
import { useTranslation } from '@edforge/i18n'
import { localDigits } from '@edforge/date-utils'
import { PresenceDot, StatusWord, isPresenceOnline, presenceBandOf, type PresenceSummaryItem } from '@edforge/ui'
import type { PersonRow } from '../../lib/people'
import { LoginChip, PersonCell, ReadyDots } from '../people-ui/parts'
import { daysAgo } from './quick-action'

function Warning({ row }: { row: PersonRow }) {
  const { t } = useTranslation('people')
  if (row.flag === 'nophone') return <span className="mt-0.5 block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('staffList.row.noPhone')}</span>
  if (row.flag === 'leftlogin') return <span className="mt-0.5 block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('staffList.row.stillSignsIn')}</span>
  return null
}

function presenceText(item: PresenceSummaryItem, t: (k: string) => string): { online: boolean; label: string } {
  const online = !item.coarse && isPresenceOnline(item.lastSeenAt)
  if (online) return { online: true, label: t('presence.onlineNow') }
  const band = presenceBandOf(item)
  return { online: false, label: t(`presence.${band}`) }
}

export function StaffPerson({ row, presence }: { row: PersonRow; presence?: PresenceSummaryItem }) {
  const { t } = useTranslation('people')
  const state = presence ? presenceText(presence, t) : null
  return (
    <>
      <PersonCell row={row} />
      {state && (
        <span className="mt-0.5 block pl-13">
          <PresenceDot online={state.online} label={state.label} />
        </span>
      )}
      {(row.flag === 'nophone' || row.flag === 'leftlogin') && (
        <span className="block pl-13">
          <Warning row={row} />
        </span>
      )}
    </>
  )
}

export function StaffClassrooms({ row }: { row: PersonRow }) {
  const { t, i18n } = useTranslation('people')
  const n = row.teaching.classrooms.length
  if (n > 0) {
    return (
      <span className="flex flex-col">
        <span className="text-[rgb(var(--text-primary))]"><b className="font-semibold tabular-nums">{localDigits(n, i18n.language)}</b> {t('staffList.row.classrooms', { count: n })}</span>
        {row.teaching.students > 0 && <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.row.students', { count: row.teaching.students, n: localDigits(row.teaching.students, i18n.language) })}</span>}
      </span>
    )
  }
  if (row.readiness.classrooms === false && row.today.kind === 'long') {
    return (
      <span className="flex flex-col">
        <span className="text-[rgb(var(--text-primary))]">{t('staffList.row.none')}</span>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('staffList.row.coveredAway')}</span>
      </span>
    )
  }
  if (row.readiness.classrooms === false) return <StatusWord tone="warning" label={t('staffList.row.noClassroom')} />
  return <span className="text-[rgb(var(--text-tertiary))]">—</span>
}

export function StaffLogin({ row, today }: { row: PersonRow; today: string }) {
  const { t, i18n } = useTranslation('people')
  const sub =
    row.login === 'invited'
      ? daysAgo(t, row.account?.lastInvitedAt, today, i18n.language)
      : row.flag === 'leftlogin' && row.account?.lastLoginAt
        ? t('staffList.row.lastSeen', { when: daysAgo(t, row.account.lastLoginAt, today, i18n.language) })
        : undefined
  return (
    <span className="flex flex-col items-start gap-0.5">
      <LoginChip login={row.login} />
      {sub && <span className="text-xs text-[rgb(var(--text-tertiary))]">{sub}</span>}
    </span>
  )
}

export function StaffSetUp({ row }: { row: PersonRow }) {
  const { t } = useTranslation('people')
  if (row.today.kind === 'suspended') return <span className="text-sm text-[rgb(var(--text-secondary))]">{t('staffList.row.paused')}</span>
  if (row.today.kind === 'left') return <span className="text-[rgb(var(--text-tertiary))]">—</span>
  return <ReadyDots row={row} />
}
