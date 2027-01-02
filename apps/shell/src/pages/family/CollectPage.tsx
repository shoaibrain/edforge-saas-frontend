/**
 * Someone else collects (approved `people/transport/someone-else`, at `/home/bus/$studentId?collect`): a parent tells the bus who takes their child off today, and
 * sees the card the helper will see.
 *
 * Differences from the drawing, until the server has them: faces are initials, "Home with a
 * friend" and "Some days" are left out, no phone number is asked, the card shows no class
 * section, and nothing is queued while offline.
 */
import { useId, useRef, useState, useLayoutEffect, type ReactNode } from 'react'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { Navigate, useNavigate, useParams } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useAcadFlag } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { readApiError } from '@edforge/api-client/errors'
import { useStudentBus } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { Avatar, ErrorState, LiveNotice, LiveSkeleton, NoAccess, PageSchoolLine, TaskCommit, TaskLayout, TaskPage, useBreakpoint, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { useDockPlace } from '@edforge/config/dock-place'
import { Field, Input } from '@edforge/ui/forms'
import { useAppStore } from '../../stores/app.store'
import { useSettings } from '../../lib/shell-context'
import { useParentChildren } from '../../hooks/useParentChildren'
import { useAuthStore } from '../../stores/auth.store'
import { addCollector, cancelChange, chooseCollector, listCollectors, uploadPhoto, type Collector } from '../../lib/child-bus/collectors-api'
import type { BusView } from '../../lib/child-bus/bus-view'

const card = 'rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] p-4'
const quiet = 'text-[rgb(var(--text-secondary))]'
const NEW = 'new'
/** A new photo is checked before it can be used: ask again with the same key until it is. */
const SCAN_TRIES = 10
const SCAN_WAIT_MS = 2000

type Change = { changeId: string; date: string; collectorId: string; name: string }

function Collect() {
  const { t, i18n } = useTranslation('portal')
  const { studentId } = useParams({ strict: false }) as { studentId?: string }
  const navigate = useNavigate()
  const client = useQueryClient()
  const online = useOnlineStatus()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const family = useParentChildren()
  const me = useAuthStore((s) => s.user?.name)
  const own = family.children.find((c) => c.studentId === studentId)
  const read = useStudentBus(schoolId, own?.studentId, { canRead: family.isParent, role: 'Parent' })
  const timeZone = useSettings().timezone || undefined
  const today = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  useFramePage()

  const list = useQuery({
    queryKey: ['messages', 'collectors', schoolId, own?.studentId],
    queryFn: () => listCollectors(schoolId!, own!.studentId),
    enabled: !!schoolId && !!own,
    retry: false,
  })

  const [picked, setPicked] = useState<string | null>(null)
  const [person, setPerson] = useState({ name: '', relationship: '' })
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [already, setAlready] = useState<string | null>(null)
  // The same person sent again after a lost answer is the same entry.
  const keys = useRef<{ add: string; change: string; upload?: string }>({ add: crypto.randomUUID(), change: crypto.randomUUID() })
  const photoInput = useId()
  const phone = useIsPhone()
  // The shell already gives a phone and a desktop their side margin; only a tablet needs the task's own.
  const tablet = useBreakpoint() === 'tablet'
  // A task: the dock steps down and the foot holds the way out and the send.
  useDockPlace({ shape: 'task', kind: 'Student' })
  /** Another person, name or photo is another entry: the old keys and upload would answer with the old one. */
  const newKeys = () => {
    keys.current = { add: crypto.randomUUID(), change: crypto.randomUUID() }
  }

  const name = own?.firstName ?? ''
  const title = t('collect.title', { name })
  const bus = read.data?.bus as (BusView & { otherCollector?: Change[] }) | null | undefined

  // On a phone the task bar carries the one heading.
  useLayoutEffect(() => {
    if (!phone || !name) return
    const handle = publishPhoneChrome({ title, hideTabBar: true })
    return () => handle.release()
  }, [phone, name, title])

  if (!schoolId) return null
  if (family.isLoading || (own && (read.state === 'loading' || list.isLoading))) {
    return (
      <div aria-busy="true">
        {!phone && <h1 className="m-0 mb-4">{title}</h1>}
        <LiveSkeleton />
      </div>
    )
  }
  if (!family.isParent || !own || read.state === 'off' || read.state === 'refused') {
    return <NoAccess page={t('collect.page')} title={t('childBus.noAccess')} who={t('childBus.noAccessWho')} />
  }
  if (list.isError || !bus) {
    return (
      <div>
        {!phone && <h1 className="m-0 mb-4">{title}</h1>}
        <ErrorState size="card" title={t('collect.error', { name })} onRetry={() => void list.refetch()} />
      </div>
    )
  }

  const drop = bus.stops.find((s) => s.stopId === bus.dropStopId)
  const stop = drop?.name
  const [h, min] = drop?.dropTime?.split(':').map(Number) ?? []
  // A timetable time is already the school's wall time.
  const dropsAt = drop?.dropTime ? new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, min)) : undefined
  // The crew is named only while a trip runs.
  const helper = bus.crew?.aideFirstName ?? bus.crew?.driverFirstName
  const first = (full: string) => full.trim().split(' ')[0]!
  const usable = (list.data?.items ?? []).filter((c) => c.status === 'active' && (c.kind === 'standing' || c.validOn?.includes(today)))
  const parents = usable.filter((c) => c.source === 'guardian')
  // Someone else: never the parent who is asking.
  const choices = usable.filter((c) => !(c.source === 'guardian' && c.name === me))
  const chosen = bus.otherCollector?.find((c) => c.date === today)
  const adding = picked === NEW
  const selected: Pick<Collector, 'name' | 'relationship'> | undefined = adding ? (person.name ? person : undefined) : choices.find((c) => c.collectorId === picked)
  const ready = !!selected && (!adding || (!!person.name.trim() && !!person.relationship.trim() && !!photo))

  const edit = (part: Partial<typeof person>) => {
    newKeys()
    setPerson({ ...person, ...part })
  }

  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ['messages'] })])

  const add = async (): Promise<string> => {
    keys.current.upload ??= await uploadPhoto(schoolId, own.studentId, photo!)
    for (let tries = 1; ; tries += 1) {
      try {
        const res = await addCollector(schoolId, own.studentId, {
          name: person.name.trim(),
          relationship: person.relationship.trim(),
          validOn: [today],
          photoUploadId: keys.current.upload,
          idempotencyKey: keys.current.add,
        })
        setAlready(res.alreadyChosen[0]?.name ?? null)
        return res.collector.collectorId
      } catch (error) {
        if (readApiError(error).code !== 'COLLECTOR_PHOTO_SCANNING' || tries >= SCAN_TRIES) throw error
        await new Promise((r) => window.setTimeout(r, SCAN_WAIT_MS))
      }
    }
  }

  const send = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const collectorId = adding ? await add() : picked!
      await chooseCollector(schoolId, own.studentId, collectorId, today, keys.current.change)
      newKeys()
      setPicked(null)
      await refresh()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const undo = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await cancelChange(schoolId, own.studentId, chosen!.changeId)
      await refresh()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const pick = (id: string) => {
    newKeys()
    setFailed(false)
    setPicked(id)
  }

  const face = (id: string, label: string, sub: string) => (
    <li key={id}>
      <button type="button" aria-pressed={picked === id} aria-label={`${label}, ${sub}`} className="ef-press flex w-24 flex-col items-center gap-1 rounded-[var(--radius-md)] border-0 bg-transparent p-1 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]" onClick={() => pick(id)} data-clarity-mask="true">
        <span className={`rounded-full ${picked === id ? 'shadow-[0_0_0_2px_rgb(var(--tint))]' : ''}`}>
          {id === NEW ? (
            <span className="grid h-14 w-14 place-items-center rounded-full bg-[rgb(var(--background-tertiary))]">
              <Camera aria-hidden="true" />
            </span>
          ) : (
            <Avatar decorative name={label} className="h-14 w-14" />
          )}
        </span>
        <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">{id === NEW ? label : label.split(' ')[0]}</span>
        <span className={`text-phone-footnote ${quiet}`}>{sub}</span>
      </button>
    </li>
  )

  const back = () => void navigate({ to: '/home/bus/$studentId', params: { studentId: own.studentId }, search: {} })

  const onCard = (key: string, label: string, sub: ReactNode, today_?: boolean) => (
    <li key={key} className="flex w-16 flex-col items-center gap-1 text-center">
      <Avatar decorative name={label} className={`h-14 w-14 ${today_ ? 'shadow-[0_0_0_2px_rgb(var(--tint))]' : ''}`} />
      <span className="text-sm font-semibold">{first(label)}</span>
      <span className={`text-phone-footnote ${quiet}`}>{sub}</span>
    </li>
  )
  // With only the parents on the list, the card shows them as usual before anyone is named.
  const usual = !selected && parents.length > 0 && parents.length === usable.length
  const preview = !chosen && (selected || usual) && (
    <section aria-labelledby="collect-preview">
      <h2 id="collect-preview" className="ef-display m-0 mb-2 text-[1.25rem] leading-[1.625rem]">
        {helper ? t('collect.previewNamed', { helper, stop }) : t('collect.preview', { stop })}
      </h2>
      <div className={card} data-clarity-mask="true">
        <div className="flex items-center gap-3">
          <Avatar decorative name={name} className="h-14 w-14" />
          <div>
            <p className="m-0 text-base font-semibold">{name}</p>
            <p className={`m-0 text-sm ${quiet}`}>{selected ? t('collect.today', { adult: first(selected.name) }) : t('collect.asUsual')}</p>
          </div>
        </div>
        <ul aria-label={t('collect.faces')} className="m-0 mt-4 flex list-none flex-wrap gap-3 p-0">
          {selected && onCard('today', selected.name, failed ? t('collect.notSent') : t('collect.todayFace'), !failed)}
          {/* The helper's card: everyone the child can be handed to today, not only the chosen one. */}
          {usable.filter((c) => c.collectorId !== picked).map((c) => onCard(c.collectorId, c.name, c.relationship))}
        </ul>
      </div>
      <p className={`m-0 mt-2 text-sm ${quiet}`}>{helper ? t('collect.previewLineNamed', { helper, name }) : t('collect.previewLine', { name })}</p>
    </section>
  )

  return (
    <TaskPage className={tablet ? undefined : 'px-0'}>
      <header className="mb-5">
        {!phone && (
          <button type="button" className="ef-btn plain touch -ms-3" onClick={back}>
            {t('collect.back', { name })}
          </button>
        )}
        {!phone && <h1 className="m-0">{title}</h1>}
        <PageSchoolLine />
        {stop && <p className={`m-0 mt-1 text-phone-subhead leading-5.5 ${quiet}`}>{dropsAt ? t('collect.subAt', { stop, time: dropsAt }) : t('collect.sub', { stop })}</p>}
      </header>
      {!online && <LiveNotice>{t('collect.offline')}</LiveNotice>}

      <TaskLayout side={preview || undefined}>
      {chosen ? (
        <div className={card} role="status">
          <p className="m-0 text-base font-semibold">{t('collect.chosen', { adult: chosen.name, name })}</p>
          <button type="button" className="ef-btn plain touch mt-2 -ms-3" onClick={() => void undo()} disabled={busy || !online}>
            {t('collect.cancel', { name })}
          </button>
          {failed && <LiveNotice tone="error">{t('collect.cancelFailed')}</LiveNotice>}
        </div>
      ) : (
        <>
          <p className="m-0 mb-2 text-sm font-semibold">{t('collect.fromList', { name })}</p>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {choices.map((c) => face(c.collectorId, c.name, c.relationship))}
            {face(NEW, t('collect.newPerson'), t('collect.withPhoto'))}
          </ul>
          {!choices.length && <p className={`m-0 mt-2 text-sm ${quiet}`}>{t('collect.empty', { name })}</p>}

          {adding && (
            <div className="mt-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <label htmlFor={photoInput} className="ef-btn plain touch">
                  <Camera aria-hidden="true" />
                  {photo ? t('collect.retake') : t('collect.takePhoto')}
                </label>
                {/* allow-native-form-control: the camera opens only from a file input with `capture` */}
                <input
                  id={photoInput}
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    newKeys()
                    setPhoto(e.target.files?.[0] ?? null)
                  }}
                />
                <span className={`text-sm ${quiet}`}>{photo ? t('collect.photoReady') : t('collect.photoWhy')}</span>
              </div>
              <Field label={t('collect.name')} controlId="collectName" optionalText={null}>
                <Input id="collectName" value={person.name} autoComplete="off" onChange={(e) => edit({ name: e.target.value })} />
              </Field>
              <Field label={t('collect.relationship', { name })} controlId="collectRelationship" optionalText={null}>
                <Input id="collectRelationship" value={person.relationship} autoComplete="off" onChange={(e) => edit({ relationship: e.target.value })} />
              </Field>
              <p className={`m-0 text-sm ${quiet}`}>{t('collect.todayOnly', { name })}</p>
            </div>
          )}
        </>
      )}
      {already && <p className={`m-0 mt-3 text-sm ${quiet}`}>{t('collect.already', { adult: already })}</p>}
      </TaskLayout>
      <TaskCommit
        wayOut={{ label: t('collect.back', { name }), onPress: back }}
        outcome={
          chosen || phone ? undefined : (
            <>
              <b className="block">{t('collect.when')}</b>
              {t('collect.ends')}
            </>
          )
        }
        failed={!chosen && failed ? t('collect.failed', { name }) : undefined}
        busy={busy && !chosen ? t('collect.sending') : undefined}
        commit={chosen ? undefined : { label: selected ? (stop ? t('collect.sendAt', { adult: first(selected.name), name, stop }) : t('collect.send', { adult: first(selected.name), name })) : t('collect.choose'), onPress: () => void send(), enabled: ready && online }}
      />
    </TaskPage>
  )
}

/** Behind acadBusPages and the school's two switches: switched off, the address goes home. */
export default function CollectPage() {
  const on = useAcadFlag('acadBusPages')
  const { status, isOn } = useFeatureSwitches()
  if (status === 'loading') return <LiveSkeleton />
  if (on && isOn('acadCollectors') && isOn('acadTransportPlanChanges')) return <Collect />
  return <Navigate to="/home" replace />
}
