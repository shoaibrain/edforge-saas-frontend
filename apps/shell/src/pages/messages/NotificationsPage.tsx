/**
 * Notifications (/messages/notifications; gap 1 "Family messages › Notifications",
 * flag acadMessagePrefs).
 *
 * One idea: you choose what reaches your pocket, and you see it first. A live
 * preview of the lock screen sits beside the choices and drops a kind the
 * moment you mute it. It shows titles only, because a lock screen is public;
 * what a note says stays in Messages behind the sign-in. The device switch is
 * per browser (up to 5); the rest follows the person to every device.
 */
import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { BellOff, Moon, Sun } from 'lucide-react'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import type { MessagePrefs, SystemNoteCategory } from '@edforge/api-client/school-life'
import { EmptyState, ErrorState, MobilePageFrame, Monogram, OfflineBanner, Skeleton, Switch, cn, focusRing, useIsPhone } from '@edforge/ui'
import { useActiveSchool } from '../../lib/shell-context'
import { card, plain } from './styles'
import { initials } from './inbox-model'
import { isSwitchedOff, useInboxAudience } from './use-inbox'
import { useMessagePrefs } from './use-prefs'
import { usePushDevice, type EnableFailure } from './use-push'

const KINDS: readonly SystemNoteCategory[] = ['attendance', 'transport', 'reminder', 'notice', 'billing', 'general']
const FALLBACK_QUIET = { start: '21:00', end: '06:00' }
const field = cn('min-h-10 rounded-[12px] bg-[rgb(var(--background-tertiary))] px-3 text-base text-[rgb(var(--text-primary))]', focusRing)

export default function NotificationsPage() {
  const { t } = useTranslation('messages')
  const phone = useIsPhone()
  const { schoolId, role } = useInboxAudience()
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadMessagePrefs')
  const { query, prefs, save } = useMessagePrefs(schoolId, role, on)
  const off = switches.status !== 'loading' && (!on || (query.isError && isSwitchedOff(query.error)))
  const loading = switches.status === 'loading' || (on && query.isPending)

  const body = off ? (
    <EmptyState size="page" icon={<BellOff />} title={t('inbox.off.title')} description={t('inbox.off.body')} action={<Link to="/messages" className={plain}>{t('notify.backInbox')}</Link>} />
  ) : loading ? (
    <Skeleton className="h-96 w-full rounded-[16px]" />
  ) : query.isError || !prefs ? (
    <ErrorState size="page" title={t('notify.failed')} onRetry={() => void query.refetch()} />
  ) : (
    <Settings prefs={prefs} saving={save.isError} onSave={(next) => save.mutate(next)} schoolId={schoolId} role={role} phone={phone} />
  )

  if (phone) {
    return (
      <MobilePageFrame chrome="pushed" title={t('notify.title')} titleDisplay="large" back={{ label: t('notify.backInbox'), href: '/messages' }}>
        <OfflineBanner className="-mx-4 mb-3" />
        {body}
      </MobilePageFrame>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-6 pt-6 pb-16 lg:px-8">
      <h1 className="ef-display m-0 text-3xl leading-9 font-semibold text-[rgb(var(--text-primary))]">{t('notify.title')}</h1>
      <OfflineBanner className="rounded-[12px]" />
      {body}
    </div>
  )
}

interface SettingsProps {
  prefs: MessagePrefs
  saving: boolean
  onSave: (next: MessagePrefs) => void
  schoolId: string | null
  role: ReturnType<typeof useInboxAudience>['role']
  phone: boolean
}

function Settings({ prefs, saving, onSave, schoolId, role, phone }: SettingsProps) {
  const { t } = useTranslation('messages')
  const device = usePushDevice(schoolId, role)
  const muted = useMemo(() => new Set(prefs.mutedCategories), [prefs.mutedCategories])
  const quiet = prefs.quietHours

  const preview = <Preview prefs={prefs} phone={phone} />
  return (
    <div className={cn('grid gap-6', !phone && 'grid-cols-[minmax(0,1fr)_minmax(0,22rem)] items-start')}>
      {phone && preview}
      <div className="flex min-w-0 flex-col gap-6">
        <Group title={phone ? t('notify.device.headThis') : t('notify.device.headThisComputer')} note={t('notify.device.limit')}>
          <Row
            title={t('notify.device.showHere')}
            body={deviceLine(device.state, t)}
            control={
              <Switch
                aria-label={t('notify.device.showHere')}
                checked={device.state === 'on'}
                disabled={device.busy || device.state === 'checking' || device.state === 'unsupported' || device.state === 'blocked'}
                onChange={(next) => void (next ? device.enable() : device.disable())}
              />
            }
          />
        </Group>
        {device.failure && <p role="alert" className="m-0 -mt-3 text-sm text-[rgb(var(--text-secondary))]">{t(failureKey[device.failure])}</p>}

        <Group title={t('notify.all.head')}>
          <Row
            title={t('notify.all.notifications')}
            body={t('notify.all.notificationsBody')}
            control={<Switch aria-label={t('notify.all.notifications')} checked={prefs.push} onChange={(push) => onSave({ ...prefs, push })} />}
          />
          <Row
            title={t('notify.all.quiet')}
            body={t('notify.all.quietBody')}
            control={<Switch aria-label={t('notify.all.quiet')} checked={quiet !== null} onChange={(next) => onSave({ ...prefs, quietHours: next ? FALLBACK_QUIET : null })} />}
          >
            {quiet && (
              <div className="flex flex-col gap-2 pt-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-[rgb(var(--text-secondary))]">
                    <Moon aria-hidden="true" className="size-4" />
                    <input type="time" aria-label={t('notify.all.from')} className={field} value={quiet.start} onChange={(e) => e.target.value && onSave({ ...prefs, quietHours: { ...quiet, start: e.target.value } })} />
                  </label>
                  <span className="text-[rgb(var(--text-secondary))]">{t('notify.all.to')}</span>
                  <label className="flex items-center gap-2 text-[rgb(var(--text-secondary))]">
                    <Sun aria-hidden="true" className="size-4" />
                    <input type="time" aria-label={t('notify.all.until')} className={field} value={quiet.end} onChange={(e) => e.target.value && onSave({ ...prefs, quietHours: { ...quiet, end: e.target.value } })} />
                  </label>
                </div>
                <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('notify.all.quietNote')}</p>
              </div>
            )}
          </Row>
        </Group>

        <Group title={t('notify.kinds.head')}>
          {KINDS.map((kind) => (
            <Row
              key={kind}
              title={t(`notify.kinds.${kind}`)}
              body={`“${t(`notify.kinds.${kind}Ex`)}”`}
              control={
                <Switch
                  aria-label={t(`notify.kinds.${kind}`)}
                  checked={!muted.has(kind)}
                  onChange={(next) => onSave({ ...prefs, mutedCategories: KINDS.filter((k) => (k === kind ? !next : muted.has(k))) })}
                />
              }
            />
          ))}
        </Group>
        {saving && <p role="alert" className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('notify.saveFailed')}</p>}
      </div>
      {!phone && <div className="sticky top-6">{preview}</div>}
    </div>
  )
}

const failureKey: Record<EnableFailure, 'notify.device.blocked' | 'notify.device.unavailable' | 'notify.device.full' | 'notify.device.failed'> = {
  blocked: 'notify.device.blocked',
  unavailable: 'notify.device.unavailable',
  limit: 'notify.device.full',
  failed: 'notify.device.failed',
}

function deviceLine(state: ReturnType<typeof usePushDevice>['state'], t: (k: string) => string): string {
  if (state === 'blocked') return t('notify.device.blocked')
  if (state === 'unsupported') return t('notify.device.unsupported')
  return state === 'on' ? t('notify.device.on') : t('notify.device.off')
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="ef-display m-0 px-1 text-lg leading-6 font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
      <div className={cn(card, 'flex flex-col divide-y divide-[rgb(var(--separator))]')}>{children}</div>
      {note && <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{note}</p>}
    </section>
  )
}

function Row({ title, body, control, children }: { title: string; body: string; control: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col px-4 py-3">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-medium text-[rgb(var(--text-primary))]">{title}</span>
          <span className="text-sm text-[rgb(var(--text-secondary))]">{body}</span>
        </span>
        {control}
      </div>
      {children}
    </div>
  )
}

/** Titles a lock screen would carry for each kind; muted kinds and a switched-off account drop out. */
function Preview({ prefs, phone }: { prefs: MessagePrefs; phone: boolean }) {
  const { t, i18n } = useTranslation('messages')
  const { activeSchool } = useActiveSchool()
  const now = useMemo(() => Date.now(), [])
  const at = (minutesAgo: number) => formatSchoolTime(new Date(now - minutesAgo * 60_000).toISOString(), { language: i18n.language })
  const shown = prefs.push ? KINDS.filter((k) => !prefs.mutedCategories.includes(k)).slice(0, 3) : []
  return (
    <section aria-label={phone ? t('notify.preview.headPhone') : t('notify.preview.head')} className="flex flex-col gap-3">
      <h2 className="ef-display m-0 px-1 text-lg leading-6 font-semibold text-[rgb(var(--text-primary))]">{phone ? t('notify.preview.headPhone') : t('notify.preview.head')}</h2>
      <div className="flex min-h-40 flex-col gap-2 rounded-[20px] bg-[rgb(var(--background-tertiary))] p-3">
        <p className={cn('m-0 text-center text-[rgb(var(--text-secondary))]', phone ? 'pt-3 text-base' : 'text-right text-sm')}>
          {formatSchoolDate(new Date(now).toISOString(), 'weekday', { language: i18n.language })}
          {!phone && ` · ${at(0)}`}
        </p>
        {phone && <p aria-hidden="true" className="ef-display m-0 pb-2 text-center text-6xl leading-none font-semibold text-[rgb(var(--text-primary))]">{at(0)}</p>}
        {shown.length === 0 ? (
          <p className="m-0 p-4 text-sm text-[rgb(var(--text-secondary))]">{t('notify.preview.empty')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {shown.map((kind, i) => (
              <li key={kind} className="flex items-center gap-3 rounded-[16px] bg-[rgb(var(--background-secondary))] p-3">
                <Monogram text={initials(activeSchool?.name ?? 'EF')} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-xs text-[rgb(var(--text-secondary))]">{t('notify.preview.app')}</span>
                  <b className="truncate text-base font-semibold text-[rgb(var(--text-primary))]">{t(`notify.kinds.${kind}Ex`)}</b>
                </span>
                <span aria-hidden="true" className="self-start text-xs text-[rgb(var(--text-secondary))]">{at([2, 10, 44][i] ?? 60)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">{t('notify.preview.muted')}</p>
      <p className="m-0 px-1 text-sm text-[rgb(var(--text-secondary))]">
        <b className="text-[rgb(var(--text-primary))]">{t('notify.preview.titles')}</b> {t('notify.preview.titlesBody')}
      </p>
    </section>
  )
}
