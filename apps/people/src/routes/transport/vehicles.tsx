/**
 * Buses and their papers (people/transport/vehicles): each bus is one line that
 * says what it needs next, and one bus at a time stands open with its papers.
 * The one that needs someone comes first.
 *
 * Differences from the drawing: the end date is typed, not read off the photo,
 * and a paper opens as its file, not in the paper reader. Renewals are not yet
 * on Today.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Bus, ChevronDown, ChevronRight, ChevronUp, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate, useSchoolToday } from '@edforge/date-utils'
import { useSchoolDocuments } from '@edforge/api-client/hooks'
import { useDockOwnsSearch, useDockPlace } from '@edforge/config/dock-place'
import { EmptyState, LiveNotice } from '@edforge/ui'
import type { TransportRouteResponseDto, TransportVehicleResponseDto } from '@aibrains/shared-types'
import { duePaper, paperLines, type PaperLine } from '../../lib/care-transport/papers'
import { Plate, toneText, usePaperWords } from './parts'
import PaperSheet from './PaperSheet'
import AddBus from './AddBus'

interface Read {
  state: string
  lines: PaperLine[]
  refetch: () => void
}

/** Reads one bus's papers and hands them up, so the page can put the bus that needs someone first. */
function Papers({ schoolId, vehicleId, today, onRead }: { schoolId: string; vehicleId: string; today: string; onRead: (id: string, read: Read) => void }) {
  const { state, data, refetch } = useSchoolDocuments(schoolId, { vehicleId })
  useEffect(() => {
    onRead(vehicleId, { state, lines: state === 'ready' ? paperLines(data?.items ?? [], today) : [], refetch })
  }, [vehicleId, state, data, today, refetch, onRead])
  return null
}

interface Props {
  schoolId: string
  buses: TransportVehicleResponseDto[]
  routes: readonly TransportRouteResponseDto[]
  manage: boolean
}

export default function Vehicles({ schoolId, buses, routes, manage }: Props) {
  const { t } = useTranslation('people')
  const today = useSchoolToday()
  const date = useSchoolDate()
  const words = usePaperWords()
  const navigate = useNavigate()
  const inDock = useDockOwnsSearch()
  const [adding, setAdding] = useState(false)
  const [reads, setReads] = useState<Record<string, Read>>({})
  const [chosen, setChosen] = useState<string | null | undefined>()
  const [paper, setPaper] = useState<{ bus: TransportVehicleResponseDto; line: PaperLine }>()
  const [added, setAdded] = useState<string>()
  const onRead = useCallback((id: string, read: Read) => setReads((all) => ({ ...all, [id]: read })), [])

  const add = manage ? () => setAdding(true) : undefined
  useDockPlace({ shape: 'list', kind: 'Bus', jobs: add ? { 'Add a bus': { onPress: add, label: t('buses.add'), icon: Plus } } : {} })

  const dueOf = (b: TransportVehicleResponseDto) => duePaper(reads[b.vehicleId]?.lines ?? [])
  const items = [...buses].sort((a, b) => (dueOf(a)?.days ?? Infinity) - (dueOf(b)?.days ?? Infinity) || a.label.localeCompare(b.label, undefined, { numeric: true }))
  const first = items[0]
  const due = first && dueOf(first)
  const dueCount = items.reduce((n, b) => n + (reads[b.vehicleId]?.lines.filter((l) => l.state === 'soon' || l.state === 'expired').length ?? 0), 0)
  // Until someone picks, the bus that needs someone stands open.
  const open = chosen === undefined ? (due ? first.vehicleId : null) : chosen
  const routeOf = (b: TransportVehicleResponseDto) => routes.find((r) => r.isActive && r.vehicleId === b.vehicleId)

  return (
    <div className="w-full max-w-160">
      {items.map((b) => (
        <Papers key={b.vehicleId} schoolId={schoolId} vehicleId={b.vehicleId} today={today} onRead={onRead} />
      ))}
      <header className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="m-0">{t('buses.title')}</h1>
          {items.length > 0 && (
            <p className="m-0 mt-1 text-phone-subhead leading-5.5 text-text-secondary">
              {[t('buses.sub', { count: items.length }), dueCount ? t('papers.dueCount', { count: dueCount }) : ''].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        {add && !inDock && items.length > 0 && (
          <button type="button" className="ef-btn plain touch" onClick={add}>
            <Plus aria-hidden="true" />
            {t('buses.add')}
          </button>
        )}
      </header>
      {due && (
        <h2 className="m-0 mb-3 text-lg font-semibold leading-6">
          {due.state === 'expired' ? t('papers.leadExpired', { bus: first.label, paper: words.name(due) }) : t('papers.lead', { bus: first.label, paper: words.name(due), count: due.days ?? 0 })}
        </h2>
      )}
      {added && <LiveNotice tone="note">{t('papers.added', { date: date.format(added, 'medium') })}</LiveNotice>}
      {adding && <AddBus schoolId={schoolId} done={() => setAdding(false)} />}
      {!items.length && !adding && (
        <EmptyState
          size="card"
          icon={<Bus aria-hidden="true" />}
          title={t('buses.empty')}
          description={t(manage ? 'buses.emptyLine' : 'buses.emptyRead')}
          action={
            add && !inDock ? (
              <button type="button" className="ef-btn filled touch" onClick={add}>
                {t('buses.add')}
              </button>
            ) : undefined
          }
        />
      )}
      {items.length > 0 && (
        <ul className="m-0 list-none rounded-xl bg-background-secondary px-4" role="list">
          {items.map((b) => {
            const read = reads[b.vehicleId]
            const need = dueOf(b)
            const missing = read?.lines.some((l) => l.state === 'missing')
            const isOpen = open === b.vehicleId
            const Chevron = isOpen ? ChevronUp : ChevronDown
            return (
              <li key={b.vehicleId} className="border-0 border-t-[0.5px] border-solid border-separator first:border-t-0">
                <button type="button" className="touch flex w-full cursor-pointer items-start gap-3 border-0 bg-transparent py-3 text-start font-sans text-inherit" aria-expanded={isOpen} onClick={() => setChosen(isOpen ? null : b.vehicleId)}>
                  <span className="min-w-0 flex-1">
                    <b className="block text-base">
                      {b.label} <Plate>{b.registrationNumber}</Plate>
                    </b>
                    <span className="block text-sm text-text-secondary">
                      {[b.busColour, t('buses.seats', { count: b.seats }), routeOf(b)?.name ?? t('buses.noRoute')].filter(Boolean).join(' · ')}
                    </span>
                    {need && <span className={`block text-sm font-semibold ${toneText[need.state as keyof typeof toneText]}`}>{words.say(need)}</span>}
                    {!need && read?.state === 'ready' && <span className="block text-sm text-text-secondary">{missing ? t('papers.someMissing') : t('papers.allInDate')}</span>}
                  </span>
                  <Chevron aria-hidden="true" className="mt-1 h-4.5 w-4.5 flex-none text-text-tertiary" />
                </button>
                {isOpen && (
                  <div className="pb-2">
                    {read?.state === 'failed' && (
                      <button type="button" className="ef-btn plain touch" onClick={read.refetch}>
                        {t('papers.retry')}
                      </button>
                    )}
                    {read?.lines.map((line) => (
                      <button
                        key={line.kind}
                        type="button"
                        className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-0 border-t-[0.5px] border-solid border-separator bg-transparent py-2 text-start font-sans text-inherit"
                        disabled={!line.doc && !manage}
                        onClick={() => setPaper({ bus: b, line })}
                      >
                        <b className="flex-1 text-sm">{words.name(line)}</b>
                        <span className={`text-sm ${line.state === 'soon' || line.state === 'expired' ? `font-semibold ${toneText[line.state]}` : 'text-text-secondary'}`}>
                          {!line.doc && manage ? t('papers.addPhoto') : words.end(line)}
                        </span>
                      </button>
                    ))}
                    <button type="button" className="ef-btn plain touch" onClick={() => void navigate({ to: '/transport/buses' as never, search: { bus: b.vehicleId } as never })}>
                      {t('buses.open', { bus: b.label })}
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {items.length > 0 && Object.values(reads).some((r) => r.state === 'ready') && <p className="mx-4 mb-0 mt-2 text-xs leading-4 text-text-tertiary">{t('papers.footer')}</p>}
      {paper && (
        <PaperSheet
          schoolId={schoolId}
          vehicleId={paper.bus.vehicleId}
          bus={paper.bus.label}
          line={paper.line}
          manage={manage}
          onClose={() => setPaper(undefined)}
          onAdded={(day) => {
            setAdded(day)
            setPaper(undefined)
          }}
        />
      )}
    </div>
  )
}
