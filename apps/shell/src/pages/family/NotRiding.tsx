/**
 * Not riding (approved `people/transport/parent-bus`, state not-riding): which
 * trip and which days, and the notices already sent with their way back.
 * Behind the school's acadTransportPlanChanges switch.
 *
 * The drawing shows no picker for "Some days…": it lists the next fourteen days.
 */
import { useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client/errors'
import { ChipMultiSelect, ChoiceChips, Drawer, LiveNotice, Segmented, useOnlineStatus } from '@edforge/ui'
import { cancelChange, sayNotRiding } from '../../lib/child-bus/collectors-api'

type Direction = 'to_school' | 'from_school'
type Trip = Direction | 'both'
type Days = 'today' | 'tomorrow' | 'some'
type Entry = { changeId: string; direction: Direction; date: string }

/** The server takes at most this many dates in one notice. */
const SOME_DAYS = 14

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

function useDayName(today: string) {
  const { t, i18n } = useTranslation('portal')
  const format = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  return (iso: string) => (iso === today ? t('notRiding.today') : iso === addDays(today, 1) ? t('notRiding.tomorrow') : format.format(new Date(`${iso}T00:00:00Z`)))
}

interface Child {
  schoolId: string
  studentId: string
  name: string
  today: string
}

export function NotRidingSheet({
  open,
  onClose,
  schoolId,
  studentId,
  name,
  today,
  morningStop,
  afternoonStop,
  onSent,
}: Child & { open: boolean; onClose: () => void; morningStop: string; afternoonStop: string; onSent: () => void }) {
  const { t } = useTranslation('portal')
  const online = useOnlineStatus()
  const dayName = useDayName(today)
  const [trip, setTrip] = useState<Trip>('from_school')
  const [days, setDays] = useState<Days>('today')
  const [some, setSome] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'started' | 'failed' | null>(null)
  // The same choice sent again after a lost answer is the same notice.
  const key = useRef<string>(crypto.randomUUID())
  const changed = () => {
    key.current = crypto.randomUUID()
    setError(null)
  }

  const dates = days === 'today' ? [today] : days === 'tomorrow' ? [addDays(today, 1)] : some
  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      await sayNotRiding(schoolId, studentId, trip === 'both' ? ['to_school', 'from_school'] : [trip], dates, key.current)
      key.current = crypto.randomUUID()
      onSent()
      onClose()
    } catch (e) {
      const { code } = readApiError(e)
      // That notice was made and then cancelled: the next send is a new one.
      if (code === 'TRANSPORT_PLAN_CANCELLED') key.current = crypto.randomUUID()
      setError(code === 'TRANSPORT_TRIP_STARTED' ? 'started' : 'failed')
    } finally {
      setBusy(false)
    }
  }

  const label = !dates.length ? t('notRiding.send_none') : days === 'some' ? t('notRiding.send_some', { count: dates.length }) : t(`notRiding.send_${days}_${trip}`)

  return (
    <Drawer
      open={open}
      onClose={onClose}
      closeDisabled={busy}
      presentation="auto"
      sheetHeight="auto"
      title={t('notRiding.title', { name })}
      closeLabel={t('close', { ns: 'common' })}
      footer={
        <button type="button" className="ef-btn filled w-full justify-center" disabled={busy || !online || !dates.length} onClick={() => void send()}>
          <Check aria-hidden="true" />
          {label}
        </button>
      }
    >
      <p className="m-0 mb-2 text-sm font-semibold">{t('notRiding.trip')}</p>
      <Segmented
        aria-label={t('notRiding.trip')}
        className="mb-4"
        value={trip}
        onChange={(v) => {
          changed()
          setTrip(v)
        }}
        options={[
          { value: 'to_school', label: t('notRiding.morning') },
          { value: 'from_school', label: t('notRiding.afternoon') },
          { value: 'both', label: t('notRiding.both') },
        ]}
      />
      <p className="m-0 mb-2 text-sm font-semibold">{t('notRiding.days')}</p>
      <ChoiceChips
        aria-label={t('notRiding.days')}
        className="mb-4"
        value={days}
        onChange={(v) => {
          changed()
          setDays(v as Days)
        }}
        options={(['today', 'tomorrow', 'some'] as const).map((value) => ({ value, label: t(`notRiding.${value}`) }))}
      />
      {days === 'some' && (
        <ChipMultiSelect
          label={t('notRiding.pick')}
          className="mb-4"
          value={some}
          onChange={(v) => {
            changed()
            setSome(v)
          }}
          options={Array.from({ length: SOME_DAYS }, (_, i) => addDays(today, i)).map((value) => ({ value, label: dayName(value) }))}
        />
      )}
      <p className="m-0 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{t(`notRiding.line_${trip}`, { name, stop: trip === 'to_school' ? morningStop : afternoonStop })}</p>
      {!online && <LiveNotice className="mt-4 mb-0">{t('notRiding.offline')}</LiveNotice>}
      {error && (
        <LiveNotice tone="error" className="mt-4 mb-0">
          {t(`notRiding.${error}`)}
        </LiveNotice>
      )}
    </Drawer>
  )
}

/** One card per notice sent; cancelling takes back every day in it. */
export function NotRidingNotices({ schoolId, studentId, name, today, entries, onChanged }: Child & { entries: readonly Entry[]; onChanged: () => void }) {
  const { t } = useTranslation('portal')
  const online = useOnlineStatus()
  const dayName = useDayName(today)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; why: 'started' | 'cancelFailed' } | null>(null)

  const notices = new Map<string, Entry[]>()
  for (const e of entries) notices.set(e.changeId, [...(notices.get(e.changeId) ?? []), e])

  const cancel = async (changeId: string) => {
    setBusy(changeId)
    setError(null)
    try {
      await cancelChange(schoolId, studentId, changeId)
      onChanged()
    } catch (e) {
      setError({ id: changeId, why: readApiError(e).code === 'TRANSPORT_TRIP_STARTED' ? 'started' : 'cancelFailed' })
    } finally {
      setBusy(null)
    }
  }

  return [...notices].map(([changeId, list]) => {
    const directions = new Set(list.map((e) => e.direction))
    const when = t('notRiding.when', {
      days: [...new Set(list.map((e) => e.date))].map(dayName).join(', '),
      trip: t(`notRiding.trip_${directions.size > 1 ? 'both' : list[0]!.direction}`),
    })
    return (
      <div key={changeId} className="mb-4 rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-3">
        <p role="status" className="m-0 text-sm leading-5">
          {t('notRiding.said', { name, when })}
        </p>
        <button type="button" className="ef-btn plain touch mt-1 -ms-3" disabled={busy !== null || !online} onClick={() => void cancel(changeId)}>
          {t('notRiding.cancel', { name })}
        </button>
        {error?.id === changeId && (
          <LiveNotice tone="error" className="mt-2 mb-0">
            {t(`notRiding.${error.why}`)}
          </LiveNotice>
        )}
      </div>
    )
  })
}
