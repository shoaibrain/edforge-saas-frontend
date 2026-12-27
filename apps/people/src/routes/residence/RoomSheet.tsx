/** How many beds and chairs the health room has, and where it is. */
import { useState } from 'react'
import { toast } from 'sonner'
import { useSetHealthRoom, type HealthRoomSetup } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import { useTranslation } from '@edforge/i18n'
import { Sheet } from '@edforge/ui'
import { PlainInput } from '@edforge/ui/forms'

const count = (typed: string, most: number): number | undefined => (/^\d+$/.test(typed.trim()) && Number(typed) <= most ? Number(typed) : undefined)

export function RoomSheet({ schoolId, room, onClose }: { schoolId: string; room: HealthRoomSetup | null; onClose: () => void }) {
  const { t } = useTranslation('people')
  const set = useSetHealthRoom(schoolId)
  const [beds, setBeds] = useState(String(room?.beds ?? ''))
  const [chairs, setChairs] = useState(String(room?.chairs ?? ''))
  const [location, setLocation] = useState(room?.location ?? '')
  const [failed, setFailed] = useState<string>()
  const b = count(beds, 50)
  const c = count(chairs, 20)
  const ready = b !== undefined && c !== undefined

  const save = async () => {
    if (!ready || set.isPending) return
    setFailed(undefined)
    try {
      await set.mutateAsync({ beds: b, chairs: c, ...(location.trim() && { location: location.trim() }) })
      toast.success(t('health.roomSaved'))
      onClose()
    } catch (error) {
      setFailed(readApiError(error).message || t('health.roomFailed'))
    }
  }

  const field = (label: string, value: string, onChange: (v: string) => void, props: { inputMode?: 'numeric'; maxLength: number }) => (
    <label className="flex flex-col gap-1 text-phone-footnote font-semibold text-[rgb(var(--text-secondary))]">
      {label}
      <PlainInput value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </label>
  )

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('health.roomTitle')}
      closeDisabled={set.isPending}
      footer={
        <div className="flex flex-col gap-2">
          {failed && <p role="alert" className="m-0 text-phone-footnote text-[rgb(var(--danger))]">{failed}</p>}
          <button type="button" className="ef-btn filled w-full" aria-disabled={!ready || set.isPending || undefined} onClick={() => void save()}>
            {t('health.saveRoom')}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {field(t('health.bedsLabel'), beds, setBeds, { inputMode: 'numeric', maxLength: 2 })}
        {field(t('health.chairsLabel'), chairs, setChairs, { inputMode: 'numeric', maxLength: 2 })}
        {field(t('health.locationLabel'), location, setLocation, { maxLength: 80 })}
      </div>
    </Sheet>
  )
}
