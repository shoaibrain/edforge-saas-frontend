/**
 * Who rides a route (people/transport/add-route, step 5), used there and on the route itself.
 * The drawing suggests riders from the stops families asked for at admission; the server keeps no
 * such ask, so they are picked by name, one stop at a time.
 */
import { useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { apiGet } from '@edforge/api-client'
import { useStudentList } from '@edforge/api-client/hooks'
import { LiveNotice, NativeSelect, useConfirm } from '@edforge/ui'
import { Field, Input } from '@edforge/ui/forms'

export interface PickedRider {
  studentId: string
  name: string
  stopId: string
}

interface Props {
  schoolId: string
  /** Absent for a route not saved yet. */
  routeId?: string
  stops: readonly { stopId: string; name: string }[]
  riders: readonly PickedRider[]
  onAdd: (rider: PickedRider) => void
  onRemove: (rider: PickedRider) => void
  busy?: boolean
  failed?: string
}

const row = 'flex items-center gap-3 border-0 border-t-[0.5px] border-solid border-separator py-2 first:border-t-0'
const list = 'm-0 list-none p-0'

export function WhoRides({ schoolId, routeId, stops, riders, onAdd, onRemove, busy, failed }: Props) {
  const { t } = useTranslation('people')
  const { confirm, sheet } = useConfirm()
  const [stopId, setStopId] = useState('')
  const [search, setSearch] = useState('')
  const [unread, setUnread] = useState(false)
  const stop = stops.find((s) => s.stopId === stopId) ?? stops[0]
  const asked = search.trim()
  const found = useStudentList(schoolId, { search: asked, status: 'active', limit: 10 }, { canRead: asked.length >= 2, role: 'Staff' })
  const matches = asked.length >= 2 ? found.rows.filter((s) => !riders.some((r) => r.studentId === s.studentId)) : []

  const add = async (studentId: string, name: string) => {
    setUnread(false)
    try {
      // Putting a child on a route takes them off any other, so ask first.
      const { assignment } = await apiGet<{ assignment: { routeId: string } | null }>(`/academics/transport/assignments/${encodeURIComponent(studentId)}`, { schoolId })
      if (assignment && assignment.routeId !== routeId && !(await confirm({ tier: 2, title: t('whoRides.move', { name }), confirmLabel: t('whoRides.moveYes'), cancelLabel: t('buses.cancel') }))) return
      onAdd({ studentId, name, stopId: stop.stopId })
      setSearch('')
    } catch {
      setUnread(true)
    }
  }

  if (!stop) return <p className="m-0 text-sm text-text-secondary">{t('addRoute.afterStops')}</p>

  return (
    <div className="flex flex-col gap-3">
      {riders.length > 0 && (
        <ul className={list} role="list" aria-label={t('whoRides.chosen')}>
          {riders.map((r) => (
            <li key={r.studentId} className={row}>
              <span className="min-w-0 flex-1" data-clarity-mask="true">
                <b className="block text-base">{r.name}</b>
                <span className="block text-sm text-text-secondary">{stops.find((s) => s.stopId === r.stopId)?.name}</span>
              </span>
              <button type="button" className="ef-btn plain touch" disabled={busy} aria-label={t('whoRides.remove', { name: r.name })} onClick={() => onRemove(r)}>
                {t('whoRides.takeOff')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <NativeSelect label={t('whoRides.stop')} optionalText={null} options={stops.map((s) => ({ value: s.stopId, label: s.name }))} value={stop.stopId} onChange={(v) => setStopId(v ?? '')} />
      <Field label={t('whoRides.find')} controlId="who-rides-find" optionalText={null}>
        <Input id="who-rides-find" type="search" value={search} autoComplete="off" onChange={(e) => setSearch(e.target.value)} />
      </Field>
      {asked.length >= 2 && found.state === 'failed' && <LiveNotice tone="error">{t('whoRides.unread')}</LiveNotice>}
      {asked.length >= 2 && found.state === 'ready' && !matches.length && <p className="m-0 text-sm text-text-secondary">{t('whoRides.none')}</p>}
      {matches.length > 0 && (
        <ul className={list} role="list">
          {matches.map((s) => {
            const name = `${s.firstName} ${s.lastName}`
            return (
              <li key={s.studentId} className={row}>
                <span className="min-w-0 flex-1 text-base" data-clarity-mask="true">
                  {name}
                </span>
                <button type="button" className="ef-btn plain touch" disabled={busy} aria-label={t('whoRides.add', { name, stop: stop.name })} onClick={() => void add(s.studentId, name)}>
                  {t('whoRides.putOn')}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {(failed || unread) && <LiveNotice tone="error">{failed || t('whoRides.unread')}</LiveNotice>}
      {sheet}
    </div>
  )
}
