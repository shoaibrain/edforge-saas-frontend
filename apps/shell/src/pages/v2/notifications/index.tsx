/**
 * Notification settings (/settings/preferences?view=notifications): what may reach this device,
 * and what its lock screen will show. Every control saves as it changes.
 */
import { useEffect, useState, type ReactNode } from 'react'
import type { MessagePrefsDto, SystemMessageCategoryDto } from '@aibrains/shared-types'
import { useMessagePrefs, usePushKey, useSaveMessagePrefs, useSchoolMessages } from '@edforge/api-client/hooks'
import type { RoleContext } from '@edforge/api-client'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Button, EmptyState, ErrorState, GroupedList, GroupedListSkeleton, InlineAlert, ListRow, Switch, PageSchoolLine, useBreakpoint, useOnlineStatus } from '@edforge/ui'
import { Input } from '@edforge/ui/forms'
import { Bell } from 'lucide-react'
import { toast } from 'sonner'
import { SettingsFrame } from '../../../components/settings/SettingsShared'
import { v2Role } from '../../../config/nav-v2'
import { useSettings } from '../../../lib/shell-context'
import { useAppStore } from '../../../stores/app.store'
import { useAuthStore } from '../../../stores/auth.store'
import { useBack } from '../../settings/phone/shared'
import { LockScreenPreview } from './LockScreenPreview'
import { categoriesFor, DEFAULT_QUIET, examplesOf, isQuiet, notifyPersona, type NotifyPersona } from './model'
import { usePushDevice } from './use-push-device'

const contextOf: Record<NotifyPersona, RoleContext> = { parent: 'Parent', student: 'Student', staff: 'Staff' }

const clockOf = (time: string, language: string) => formatSchoolTime(`2000-01-01T${time}:00Z`, { timeZone: 'UTC', language })

export default function NotificationSettingsPage() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const { t } = useTranslation('settings')
  const back = useBack(t('preferences.title'), '/settings/preferences', {})
  const persona = notifyPersona(v2Role(user, schoolId))
  return (
    <SettingsFrame title={t('notificationSettings.title')} back={back}>
      <PageSchoolLine />
      {user && schoolId ? (
        <Notifications key={`${schoolId}:${persona}`} schoolId={schoolId} userId={user.id} persona={persona} />
      ) : (
        <InlineAlert variant="info">{t('schoolPages.noSchool')}</InlineAlert>
      )}
    </SettingsFrame>
  )
}

type Changed = 'push' | 'quiet' | SystemMessageCategoryDto

function Notifications({ schoolId, userId, persona }: { schoolId: string; userId: string; persona: NotifyPersona }) {
  const { t } = useTranslation('settings')
  const role = contextOf[persona]
  const read = useMessagePrefs(schoolId, { role })

  if (read.state === 'loading') return <GroupedListSkeleton label={t('notificationSettings.loading')} rows={4} />
  if (read.state === 'off') return <EmptyState size="card" icon={<Bell />} title={t('notificationSettings.off.title')} description={t('notificationSettings.off.body')} />
  if (read.state !== 'ready') return <ErrorState size="card" title={t('notificationSettings.failed')} onRetry={read.refetch} />
  return <Ready schoolId={schoolId} userId={userId} persona={persona} prefs={read.data!} />
}

function Ready({ schoolId, userId, persona, prefs }: { schoolId: string; userId: string; persona: NotifyPersona; prefs: MessagePrefsDto }) {
  const { t, i18n } = useTranslation('settings')
  const role = contextOf[persona]
  const layout = useBreakpoint()
  const settings = useSettings()
  const online = useOnlineStatus()
  const save = useSaveMessagePrefs(schoolId, role)
  const notes = useSchoolMessages(schoolId, { role })
  const key = usePushKey()
  const device = usePushDevice(schoolId, `${userId}:${role}:${schoolId}`, role)
  const [unsaved, setUnsaved] = useState<Changed | null>(null)
  const now = useSchoolClock(settings.timezone)

  const language = i18n.language
  const name = (c: SystemMessageCategoryDto) => t(`notificationSettings.category.${c}`)
  const here = t(`notificationSettings.device.${layout === 'phone' ? 'phone' : layout === 'tablet' ? 'ipad' : 'desktop'}`)
  const examples = examplesOf(notes.rows)
  const muted = new Set(prefs.mutedCategories)
  const categories = categoriesFor(persona)
  const quiet = prefs.quietHours

  const change = (what: Changed, next: MessagePrefsDto, said: string) => {
    setUnsaved(null)
    save.mutate(next, { onSuccess: () => toast.success(said), onError: () => setUnsaved(what) })
  }
  const failedLine = (what: Changed, label: string) =>
    unsaved === what && (
      <li className="list-none px-4 py-2">
        <InlineAlert variant="warning">{t('notificationSettings.unsaved', { name: label })}</InlineAlert>
      </li>
    )

  const unavailable = device.failure === 'unavailable' || (device.state !== 'on' && key.state === 'failed')
  const blocked = device.state === 'blocked'
  const unsupported = device.state === 'unsupported'
  const full = device.failure === 'limit'
  const isNew = device.state === 'new' && !unavailable && !full
  const turnOn = () => void device.enable(key.data?.publicKey)

  const hereWord = blocked
    ? t('notificationSettings.here.blocked')
    : unsupported || unavailable
      ? t('notificationSettings.here.unavailable')
      : full
        ? t('notificationSettings.here.notAdded')
        : isNew
          ? t('notificationSettings.here.notSetUp')
          : !online
            ? t('notificationSettings.here.offline')
            : device.state === 'on'
              ? t('notificationSettings.here.on')
              : t('notificationSettings.here.off')

  const thisDevice = (
    <GroupedList header={t('notificationSettings.thisDevice', { device: here })} footer={blocked || unavailable || unsupported || full || isNew ? undefined : t('notificationSettings.fiveFooter')}>
      <ListRow
        title={t('notificationSettings.showHere')}
        subtitle={<Whole>{hereWord}</Whole>}
        control={
          isNew || device.state === 'checking' ? undefined : (
            <Switch
              aria-label={t('notificationSettings.showHereOn', { device: here })}
              checked={device.state === 'on'}
              disabled={device.busy || !online || blocked || unsupported || unavailable || full}
              onChange={(on) => (on ? turnOn() : void device.disable())}
            />
          )
        }
      />
      {blocked && (
        <Detail>
          <p className="m-0">{t('notificationSettings.blocked')}</p>
          <Button variant="plain" onClick={() => void device.check()}>
            {t('notificationSettings.checkAgain')}
          </Button>
        </Detail>
      )}
      {(unavailable || unsupported) && (
        <Detail>
          <p className="m-0">{t(unsupported ? 'notificationSettings.unsupported' : 'notificationSettings.unavailable', { device: here })}</p>
          {unavailable && (
            <Button variant="plain" onClick={() => (key.refetch(), void device.check())}>
              {t('notificationSettings.tryAgain')}
            </Button>
          )}
        </Detail>
      )}
      {full && (
        <Detail>
          <p className="m-0 font-semibold">{t('notificationSettings.full')}</p>
          <p className="m-0">{t('notificationSettings.fullHow', { device: here })}</p>
        </Detail>
      )}
      {device.failure === 'failed' && (
        <Detail>
          <p className="m-0">{t('notificationSettings.deviceFailed')}</p>
        </Detail>
      )}
      {isNew && (
        <Detail>
          <p className="m-0">{t('notificationSettings.turnOnBody', { device: here })}</p>
          <Button variant="filled" disabled={device.busy || !online || key.state !== 'ready'} onClick={turnOn}>
            {t('notificationSettings.turnOn', { device: here })}
          </Button>
        </Detail>
      )}
    </GroupedList>
  )

  const times = quiet ?? DEFAULT_QUIET
  const quietNow = prefs.push && isQuiet(quiet, now)
  const saveTimes = (next: { start: string; end: string }) =>
    change('quiet', { ...prefs, quietHours: next }, t('notificationSettings.saved.quietTimes', { start: clockOf(next.start, language), end: clockOf(next.end, language) }))

  const everywhere = (
    <GroupedList header={t('notificationSettings.allDevices')}>
      <ListRow
        title={t('notificationSettings.notifications')}
        subtitle={<Whole>{t(prefs.push ? 'notificationSettings.pushOn' : 'notificationSettings.pushOff')}</Whole>}
        control={
          <Switch
            aria-label={t('notificationSettings.notificationsAll')}
            checked={prefs.push}
            disabled={!online}
            onChange={(on) => change('push', { ...prefs, push: on }, t(on ? 'notificationSettings.saved.pushOn' : 'notificationSettings.saved.pushOff'))}
          />
        }
      />
      {failedLine('push', t('notificationSettings.notifications'))}
      <ListRow
        title={t('notificationSettings.quiet')}
        subtitle={<Whole>{quietNow ? t('notificationSettings.quietUntil', { time: clockOf(times.end, language) }) : t(persona === 'parent' ? 'notificationSettings.quietParent' : 'notificationSettings.quietBody')}</Whole>}
        control={
          <Switch
            aria-label={t('notificationSettings.quiet')}
            checked={!!quiet}
            disabled={!online || !prefs.push}
            onChange={(on) => change('quiet', { ...prefs, quietHours: on ? DEFAULT_QUIET : null }, t(on ? 'notificationSettings.saved.quietOn' : 'notificationSettings.saved.quietOff'))}
          />
        }
      />
      {quiet && (
        <li className="flex flex-wrap items-center gap-2 px-4 pb-3 pt-1">
          <TimeInput label={t('notificationSettings.quietFrom')} value={quiet.start} disabled={!online || !prefs.push} onCommit={(start) => saveTimes({ ...quiet, start })} />
          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('notificationSettings.to')}</span>
          <TimeInput label={t('notificationSettings.quietTo')} value={quiet.end} disabled={!online || !prefs.push} onCommit={(end) => saveTimes({ ...quiet, end })} />
          <span className="basis-full text-xs text-[rgb(var(--text-secondary))]">{t('notificationSettings.schoolTime')}</span>
        </li>
      )}
      {failedLine('quiet', t('notificationSettings.quiet'))}
    </GroupedList>
  )

  const buzz = (
    <GroupedList header={t('notificationSettings.what')} footer={t('notificationSettings.whatFooter')}>
      {categories.map((c) => [
        <ListRow
          key={c}
          title={name(c)}
          subtitle={examples[c] ? <Whole>{`“${examples[c]}”`}</Whole> : undefined}
          control={
            <Switch
              aria-label={name(c)}
              checked={!muted.has(c)}
              disabled={!online || !prefs.push}
              onChange={(on) =>
                change(
                  c,
                  { ...prefs, mutedCategories: on ? prefs.mutedCategories.filter((m) => m !== c) : [...prefs.mutedCategories, c] },
                  t(on ? 'notificationSettings.saved.categoryOn' : 'notificationSettings.saved.categoryOff', { name: name(c) }),
                )
              }
            />
          }
        />,
        unsaved === c && <li key={`${c}-unsaved`} className="list-none px-4 py-2"><InlineAlert variant="warning">{t('notificationSettings.unsaved', { name: name(c) })}</InlineAlert></li>,
      ])}
    </GroupedList>
  )

  const newest = [...notes.rows].sort((a, b) => b.deliveredAt.localeCompare(a.deliveredAt)).filter((n) => categories.includes(n.category))
  const today = schoolToday(settings.timezone)
  const preview = (
    <LockScreenPreview
      device={layout === 'phone' ? 'phone' : layout === 'tablet' ? 'ipad' : 'desktop'}
      date={formatSchoolDate(today, 'weekday', { language, timeZone: settings.timezone })}
      time={clockOf(now, language)}
      notes={newest.filter((n) => !muted.has(n.category)).map((n) => ({ id: `${n.sendId}:${n.deliveredAt}`, title: n.title }))}
      silent={!prefs.push || device.state !== 'on'}
      quietUntil={quietNow ? clockOf(times.end, language) : undefined}
      hidden={[...new Set(newest.filter((n) => muted.has(n.category)).map((n) => name(n.category)))]}
    />
  )

  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div className="order-2 flex min-w-0 flex-col gap-5 md:order-1">
        {thisDevice}
        {everywhere}
        {buzz}
      </div>
      <div className="order-1 min-w-0 md:sticky md:top-3 md:order-2">{preview}</div>
    </div>
  )
}

/** A row's second line, wrapped: the list row cuts it off, which loses it at large text. */
function Whole({ children }: { children: ReactNode }) {
  return <span className="whitespace-normal">{children}</span>
}

function Detail({ children }: { children: ReactNode }) {
  return <li className="flex flex-col items-start gap-2 px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{children}</li>
}

/** Saves when the person leaves the field, not at every digit. */
function TimeInput({ label, value, disabled, onCommit }: { label: string; value: string; disabled: boolean; onCommit: (next: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  return (
    <Input
      type="time"
      aria-label={label}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft && draft !== value ? onCommit(draft) : setDraft(value))}
      className="w-auto"
    />
  )
}

/** HH:MM now on the school's clock, moving each minute. */
function useSchoolClock(timeZone: string) {
  const read = () => new Date().toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])
  return read()
}
