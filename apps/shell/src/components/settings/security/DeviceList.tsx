/**
 * Where you're signed in, one row per browser + system: "Chrome on macOS ·
 * 3 sessions". This device first, then the newest; three rows, then a
 * "Show all" button. Signing a row out ends every session in it.
 */
import { useId, useState } from 'react'
import { Laptop, Smartphone, Tablet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, StatusBadge } from '@edforge/ui'
import type { DeviceGroup } from '@/lib/settings/security'
import { useDeviceGroupName } from './useDeviceName'
import { useWhen } from './useWhen'

const DEVICE_ICON = { desktop: Laptop, mobile: Smartphone, tablet: Tablet, unknown: Laptop } as const

export const DEVICES_FIRST = 3

function DeviceGroupRow({ group, onSignOut, busy }: { group: DeviceGroup; onSignOut: (group: DeviceGroup) => void; busy: boolean }) {
  const { t } = useTranslation('settings')
  const when = useWhen()
  const nameOf = useDeviceGroupName()
  const Icon = DEVICE_ICON[group.deviceType] ?? Laptop
  const name = nameOf(group)
  return (
    <li className="flex min-h-15 items-center gap-3.5 border-t border-[rgb(var(--border-secondary))] py-2.5 first:border-t-0">
      <Icon className="h-5 w-5 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <b className="block text-sm font-semibold">{name}</b>
        <span className="block text-sm text-[rgb(var(--text-secondary))]">
          {[group.location, t('security.page.lastActive', { when: when(group.lastActivityAt) })].filter(Boolean).join(' · ')}
        </span>
      </span>
      {group.isCurrent ? (
        <StatusBadge tone="success">{t('security.page.thisDevice')}</StatusBadge>
      ) : (
        <Button variant="outline" size="sm" onClick={() => onSignOut(group)} disabled={busy} aria-label={t('security.page.signOutDevice', { device: name })}>
          {t('security.signOutConfirm')}
        </Button>
      )}
    </li>
  )
}

export function DeviceList({ groups, onSignOut, busy }: { groups: DeviceGroup[]; onSignOut: (group: DeviceGroup) => void; busy: boolean }) {
  const { t } = useTranslation('settings')
  const [showAll, setShowAll] = useState(false)
  const listId = useId()
  const shown = showAll ? groups : groups.slice(0, DEVICES_FIRST)
  return (
    <>
      <ul id={listId} className="m-0 list-none p-0">
        {shown.map((g) => (
          <DeviceGroupRow key={g.key} group={g} onSignOut={onSignOut} busy={busy} />
        ))}
      </ul>
      {groups.length > DEVICES_FIRST && (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          aria-expanded={showAll}
          aria-controls={listId}
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? t('security.v2.devices.showFewer') : t('security.v2.devices.showAll', { total: groups.length })}
        </Button>
      )}
    </>
  )
}
