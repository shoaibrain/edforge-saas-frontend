import { useTranslation } from '@edforge/i18n'
import type { DeviceGroup } from '@/lib/settings/security'

/** "Chrome on macOS". */
export function useDeviceName() {
  const { t } = useTranslation('settings')
  return (group: Pick<DeviceGroup, 'browser' | 'os'>) =>
    t('security.page.deviceName', { browser: group.browser || t('security.page.unknownBrowser'), os: group.os || t('security.page.unknownOs') })
}

/** "Chrome on macOS", or "Chrome on macOS · 3 sessions" for a group. */
export function useDeviceGroupName() {
  const { t } = useTranslation('settings')
  const deviceName = useDeviceName()
  return (group: Pick<DeviceGroup, 'browser' | 'os' | 'sessions'>) => {
    const device = deviceName(group)
    return group.sessions.length > 1 ? t('security.v2.devices.groupName', { device, count: group.sessions.length }) : device
  }
}
