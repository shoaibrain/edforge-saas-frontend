/**
 * Turning notifications on or off for this browser. Nothing is drawn until the
 * server answers this person's preferences, so a school whose switch is off
 * sees no trace of it.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { RoleContext } from '@edforge/api-client'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, ListRow, Switch, useBreakpoint, useOnlineStatus } from '@edforge/ui'
import { usePushDevice } from '@/hooks/usePushDevice'
import { portalPersona } from '@/lib/phone-persona'
import { readMessagePrefs, readPushKey, saveMessagePrefs, type MessagePrefs } from '@/lib/push-api'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'

export function DeviceNotifications() {
  const user = useAuthStore((s) => s.user)
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const persona = portalPersona(user, schoolId)
  const role: RoleContext = persona === 'parent' ? 'Parent' : persona === 'student' ? 'Student' : 'Staff'
  const prefsKey = ['push-device-prefs', user?.id, schoolId, role]
  const prefs = useQuery({ queryKey: prefsKey, queryFn: () => readMessagePrefs(schoolId!, role), enabled: !!user && !!schoolId, retry: false })
  if (!user || !schoolId || !prefs.data) return null
  return <ThisDevice key={`${schoolId}:${role}`} userId={user.id} schoolId={schoolId} role={role} prefs={prefs.data} prefsKey={prefsKey} />
}

interface ThisDeviceProps {
  userId: string
  schoolId: string
  role: RoleContext
  prefs: MessagePrefs
  prefsKey: readonly unknown[]
}

function ThisDevice({ userId, schoolId, role, prefs, prefsKey }: ThisDeviceProps) {
  const { t } = useTranslation('settings')
  const layout = useBreakpoint()
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const key = useQuery({ queryKey: ['push-key'], queryFn: readPushKey, retry: false })
  const device = usePushDevice(schoolId, `${userId}:${role}:${schoolId}`, role)
  const here = t(`deviceNotifications.device.${layout === 'phone' ? 'phone' : layout === 'tablet' ? 'ipad' : 'desktop'}`)

  const on = device.state === 'on' && prefs.push
  const unavailable = device.failure === 'unavailable' || (!on && key.isError)
  const blocked = device.state === 'blocked'
  const unsupported = device.state === 'unsupported'
  const full = device.failure === 'limit'
  const isNew = device.state === 'new' && !unavailable && !full

  const turnOn = async () => {
    // Off for every device is a setting of its own; turning one on means wanting them.
    if (!prefs.push) {
      try {
        queryClient.setQueryData(prefsKey, await saveMessagePrefs(schoolId, { ...prefs, push: true }, role))
      } catch {
        return
      }
    }
    await device.enable(key.data?.publicKey)
  }

  const state = blocked
    ? 'blocked'
    : unsupported || unavailable
      ? 'unavailable'
      : full
        ? 'notAdded'
        : isNew
          ? 'notSetUp'
          : !online
            ? 'offline'
            : on
              ? 'on'
              : 'off'

  return (
    <GroupedList header={t('deviceNotifications.thisDevice', { device: here })} footer={t('deviceNotifications.fiveFooter')}>
      <ListRow
        title={t('deviceNotifications.showHere')}
        subtitle={<span className="whitespace-normal">{t(`deviceNotifications.here.${state}`)}</span>}
        control={
          isNew || device.state === 'checking' ? undefined : (
            <Switch
              aria-label={t('deviceNotifications.showHereOn', { device: here })}
              checked={on}
              disabled={device.busy || !online || blocked || unsupported || unavailable || full}
              onChange={(next) => void (next ? turnOn() : device.disable())}
            />
          )
        }
      />
      {blocked && (
        <Detail>
          <p className="m-0">{t('deviceNotifications.blocked')}</p>
          <Button variant="link" onClick={() => void device.check()}>
            {t('deviceNotifications.checkAgain')}
          </Button>
        </Detail>
      )}
      {(unavailable || unsupported) && (
        <Detail>
          <p className="m-0">{t(unsupported ? 'deviceNotifications.unsupported' : 'deviceNotifications.unavailable', { device: here })}</p>
          {unavailable && (
            <Button variant="link" onClick={() => (void key.refetch(), void device.check())}>
              {t('deviceNotifications.tryAgain')}
            </Button>
          )}
        </Detail>
      )}
      {full && (
        <Detail>
          <p className="m-0 font-semibold">{t('deviceNotifications.full')}</p>
          <p className="m-0">{t('deviceNotifications.fullHow', { device: here })}</p>
        </Detail>
      )}
      {device.failure === 'failed' && (
        <Detail>
          <p className="m-0">{t('deviceNotifications.deviceFailed')}</p>
        </Detail>
      )}
      {!prefs.push && (
        <Detail>
          <p className="m-0">{t('deviceNotifications.everywhereOff')}</p>
        </Detail>
      )}
      {isNew && (
        <Detail>
          <p className="m-0">{t('deviceNotifications.turnOnBody', { device: here })}</p>
          <Button variant="primary" disabled={device.busy || !online || !key.data} onClick={() => void turnOn()}>
            {t('deviceNotifications.turnOn', { device: here })}
          </Button>
        </Detail>
      )}
    </GroupedList>
  )
}

function Detail({ children }: { children: React.ReactNode }) {
  return <li className="flex flex-col items-start gap-2 px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{children}</li>
}
