/**
 * Attendance devices (design: pending/devices/devices), at
 * /settings?view=devices. The organization admin adds and revokes the readers
 * at the school's ways in. A new device's key is shown once: it stays in this
 * page's memory until the panel closes, and is never cached or logged.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Dialog, DialogPanel, DialogTitle, Description, Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, CircleCheck, Copy, Ellipsis, EyeOff, IdCard, KeyRound, Plus, QrCode, RefreshCw, WifiOff } from 'lucide-react'
import { Button, Drawer, ErrorState, FreshLine, MobilePageFrame, NoAccess, OfflineLine, Segmented, Skeleton, SkeletonRows, SkeletonStatus, cn, focusRing, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import { ChoiceChips, PlainInput } from '@edforge/ui/forms'
import { useDockPlace, useFramePage, type DockPlace } from '@edforge/config/dock-place'
import { useFeatureSwitches } from '@edforge/api-client/features'
import { useUserDisplayNames } from '@edforge/finance-services'
import { apiGet, apiPatch, apiPost } from '@edforge/api-client'
import { isRefusal } from '@edforge/api-client/errors'
import { formatSchoolTime, localDigits, schoolDayOf, useSchoolDate, useSchoolSettings } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { showErrorToast } from '@/components/RequestIdRef'
import { byPlace, inSentence, isQuiet, keyGroups, seenAs, type AttendanceDevice } from '@/lib/settings/devices'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { useAppStore } from '@/stores/app.store'
import { useAuthStore } from '@/stores/auth.store'
import { PageTitle } from './v2/PageTitle'

const PATH = '/academics/devices'

export default function DevicesPage() {
  const { t } = useTranslation('settings')
  const isAdmin = useAuthStore((s) => s.user?.globalRole) === 'TenantAdmin'
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const switches = useFeatureSwitches()
  const on = switches.isOn('acadDevices')
  if (!isAdmin) return <Refused />
  if (!schoolId) return null
  if (!on && switches.status !== 'loading') return <Frame><Off /></Frame>
  return on ? <Devices key={schoolId} schoolId={schoolId} /> : <Frame><Loading title={t('devices.title')} /></Frame>
}

function Refused() {
  const { t } = useTranslation('settings')
  useBack()
  // The drawing's refusal keeps the page's own name and trail above the card.
  return (
    <Frame>
      <NoAccess title={t('devices.noAccessTitle')} who={t('devices.noAccessWho')} />
    </Frame>
  )
}

function WideMargins() {
  useFramePage()
  return null
}

/** The page's name, its way back, and its trail: the place is a view of /settings, so the frame has no path to build one from. */
function Frame({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const { t } = useTranslation('settings')
  const title = t('devices.title')
  const settings = t('devices.back')
  useEffect(() => {
    const send = (items: { label: string; path?: string }[]) => window.dispatchEvent(new CustomEvent('edforge:trail', { detail: { path: '/settings', items } }))
    send([{ label: settings, path: '/settings' }, { label: title }])
    return () => void send([])
  }, [settings, title])
  return (
    <MobilePageFrame
      chrome="root"
      title={title}
      className="bg-transparent"
      desktopHeader={
        <>
          <WideMargins />
          <div data-page-head className="flex items-start justify-between gap-4">
            <PageTitle title={title} />
            {action && <div className="flex-none pt-2">{action}</div>}
          </div>
        </>
      }
    >
      {/* One block: the phone frame spaces its own children, and the drawing sets these gaps. */}
      <div>
        {children}
      </div>
    </MobilePageFrame>
  )
}

function useBack(jobs?: DockPlace['jobs'], covered = false) {
  const { t } = useTranslation('settings')
  // Under an open panel the design draws no dock.
  useDockPlace({ shape: covered ? 'task' : 'record', kind: 'SchoolSettings', back: { label: t('devices.back'), href: '/settings' }, jobs })
}

function Calm({ title, children }: { title: string; children: string }) {
  return (
    <div role="status" className="max-w-140 rounded-2xl bg-background-secondary px-6 py-7 text-phone-subhead leading-5.5 text-text-secondary">
      <b className="mb-1 block font-semibold text-text-primary">{title}</b>
      {children}
    </div>
  )
}

function Off() {
  const { t } = useTranslation('settings')
  useBack()
  return <Calm title={t('devices.off.title')}>{t('devices.off.body')}</Calm>
}

function Loading({ title }: { title: string }) {
  useBack()
  return (
    <SkeletonStatus label={title}>
      <Skeleton className="mb-3 h-6.5 w-[46%]" />
      <Skeleton className="mb-6 h-3.5 w-[70%]" />
      <SkeletonRows rows={5} />
    </SkeletonStatus>
  )
}

const codeOf = (error: unknown): string | undefined =>
  (error as { code?: string; response?: { data?: { code?: string } } } | null)?.response?.data?.code ?? (error as { code?: string } | null)?.code

type Panel = { kind: 'add' } | { kind: 'key'; device: AttendanceDevice; key: string } | { kind: 'revoke'; device: AttendanceDevice } | null

function Devices({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('settings')
  const online = useOnlineStatus()
  const phone = useIsPhone()
  // In the hand (phone, iPad) the page's job is the dock's (DK-16).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const inDock = phone || touch
  const queryClient = useQueryClient()
  const { format } = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const [panel, setPanel] = useState<Panel>(null)

  const key = ['academics', 'devices', schoolId]
  const read = useQuery({
    queryKey: key,
    queryFn: () => apiGet<{ items: AttendanceDevice[] }>(PATH, { schoolId }),
    retry: false,
    // The frame remounts the page as its margins change: a failed read waits for Try again, or it loops.
    retryOnMount: false,
  })
  const devices = read.data?.items.filter((d) => d.status === 'active')
  // Who added each one; a name not read yet is not written.
  const names = useUserDisplayNames(devices?.map((d) => d.createdBy) ?? [])
  const off = codeOf(read.error) === 'DEVICES_DISABLED'
  const refused = !off && isRefusal(read.error)

  const revoke = useMutation({
    mutationFn: (d: AttendanceDevice) => apiPatch<AttendanceDevice>(`${PATH}/${d.deviceId}`, { schoolId, version: d.version, status: 'retired' }),
    onSuccess: () => setPanel(null),
    onError: (error) => showErrorToast(serverErrorMessage(error, t), error),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  const add = () => online && setPanel({ kind: 'add' })
  const canAdd = !!devices
  const covered = !phone && (panel?.kind === 'add' || panel?.kind === 'key')
  useBack(inDock && canAdd && !panel ? { 'Add a device': { onPress: add, label: t('devices.add'), icon: Plus, style: phone ? 'filled' : 'create', drawn: true, enabled: online } } : undefined, covered)

  if (refused) return <Refused />

  // Under a panel the job is a quiet button in the head, on an iPad too (P-2: one filled button).
  const addButton = canAdd && !phone && (!touch || !!panel) && (
    <Button variant={panel ? 'gray' : 'filled'} size={touch ? 'lg' : undefined} onClick={add} aria-disabled={!online || undefined}>
      <Plus aria-hidden="true" className="!size-5" />
      {t('devices.add')}
    </Button>
  )

  const now = new Date()
  const n = (v: number) => localDigits(v, i18n.language)
  const clock = (at: string) => formatSchoolTime(at, { timeZone, language: i18n.language })
  const day = (at: string) => format(schoolDayOf(at, timeZone) ?? at, 'monthDay')

  const body = () => {
    if (off) return <Calm title={t('devices.off.title')}>{t('devices.off.body')}</Calm>
    if (read.isPending) return <Loading title={t('devices.title')} />
    if (!devices) return <ErrorState title={t('devices.loadFailed')} onRetry={() => void read.refetch()} />

    const how = (
      <p className="mb-5.5 mt-0 max-w-[70ch] text-sm leading-5 text-text-secondary">
        {t('devices.how')}{' '}
        <Link to={'/people/attendance' as never} search={{ view: 'gate' } as never} className={cn('whitespace-nowrap font-medium text-[rgb(var(--tint))] no-underline touch:-my-2.75 touch:inline-block touch:py-2.75', focusRing)}>
          {t('devices.gateTimes')}
        </Link>
      </p>
    )
    const lead = 'ef-display mb-1.5 mt-0 max-w-[36ch] text-xl font-[650] leading-6.5 text-text-primary md:text-2xl md:leading-7.5'

    if (!devices.length) {
      return (
        <>
          <p className={lead}>{t('devices.emptyLead')}</p>
          {how}
          <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6">
            <div>
              <h2 className="mx-4 mb-1.5 mt-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{t('devices.sample.head')}</h2>
              <div aria-hidden="true" className="rounded-[var(--radius-md)] py-1 text-text-tertiary shadow-[inset_0_0_0_1.5px_rgb(var(--separator))]">
                <div className="flex min-h-16 items-center gap-3.5 px-4 py-2.5">
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] shadow-[inset_0_0_0_1.5px_rgb(var(--separator))]">
                    <IdCard className="h-5.5 w-5.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block text-base font-medium leading-5.5">{t('devices.sample.name')}</b>
                    <small className="block text-phone-footnote leading-4.5">{t('devices.sample.line')}</small>
                  </span>
                  <small className="text-phone-footnote leading-5 text-text-secondary">{t('devices.seen.now')}</small>
                </div>
              </div>
            </div>
            {!phone && (
              <aside className="rounded-2xl bg-background-secondary px-4.5 pb-1.5 pt-4.5 dark:border-[0.5px] dark:border-separator">
                <h2 className="ef-display mb-2.5 mt-0 text-lg font-semibold leading-6.5 text-text-primary">{t('devices.adding.head')}</h2>
                <ol className="m-0 list-none p-0 [counter-reset:step]">
                  {(['one', 'two', 'three'] as const).map((step) => (
                    <li
                      key={step}
                      className="relative pb-3.5 pl-8.5 text-sm leading-5 text-text-secondary before:absolute before:-top-0.5 before:left-0 before:grid before:h-6 before:w-6 before:place-items-center before:rounded-full before:bg-background-tertiary before:text-phone-footnote before:font-semibold before:text-text-primary [counter-increment:step] before:content-[counter(step)] [&:lang(ne)]:before:content-[counter(step,devanagari)]"
                    >
                      <Rich text={t(`devices.adding.${step}`)} />
                    </li>
                  ))}
                </ol>
              </aside>
            )}
          </div>
        </>
      )
    }

    const seen = new Map(devices.map((d) => [d.deviceId, seenAs(d, now, timeZone)]))
    const quiet = devices.filter((d) => isQuiet(seen.get(d.deviceId)!))
    const places = byPlace(devices).filter((p) => p.place).length
    const morning = (at: string) => schoolDayOf(at, timeZone) === schoolDayOf(now, timeZone) && Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(new Date(at))) < 12
    const allSent = devices.every((d) => d.lastSeenAt && morning(d.lastSeenAt))

    let sentence: string
    if (quiet.length === 1 && quiet[0].lastSeenAt) {
      const name = inSentence(quiet[0].label)
      sentence = seen.get(quiet[0].deviceId) === 'yesterday'
        ? t('devices.lead.quietYesterday', { name, time: clock(quiet[0].lastSeenAt) })
        : t('devices.lead.quietSince', { name, date: day(quiet[0].lastSeenAt) })
    } else {
      const count = t('devices.lead.devices', { count: devices.length, n: n(devices.length) })
      const total = places ? t('devices.lead.atWays', { devices: count, ways: t('devices.lead.ways', { count: places, n: n(places) }) }) : t('devices.lead.only', { devices: count })
      sentence = allSent ? `${total} ${t('devices.lead.allSent')}` : total
    }

    return (
      <>
        <p className={lead}>{sentence}</p>
        {online ? (
          <FreshLine asOf={read.dataUpdatedAt || null} className="mb-5" />
        ) : (
          <OfflineLine asOf={clock(new Date(read.dataUpdatedAt).toISOString())} offline savesHere={false} note={t('devices.offlineNote')} className="mb-3" />
        )}
        {how}
        {!online && (
          <p className="-mt-3 mb-5 flex items-center gap-1.5 text-phone-footnote leading-5.5 text-text-secondary">
            <WifiOff aria-hidden="true" className="h-4 w-4 flex-none" />
            {t('devices.offlineAdd')}
          </p>
        )}
        {byPlace(devices).map(({ place, devices: rows }) => (
          <section key={place ?? ''} className="mb-5" aria-label={place ?? t('devices.title')}>
            {place && <h2 className="mx-4 mb-1.5 mt-0 text-phone-footnote font-semibold leading-4.5 text-text-secondary">{place}</h2>}
            <div className="ef-group overflow-hidden rounded-xl bg-background-secondary [&>div+div]:border-t [&>div+div]:border-separator">
              {rows.map((d) => {
                const how_ = seen.get(d.deviceId)!
                const late = isQuiet(how_)
                const kind = d.accepts.includes('rfid_card') ? 'card' : d.accepts.includes('qr') ? 'qr' : undefined
                const Icon = kind === 'qr' ? QrCode : IdCard
                const name = names[d.createdBy]
                const line = [kind && t(`devices.kind.${kind}`), name && t('devices.addedBy', { name })].filter(Boolean).join(' · ')
                const given = t(how_ === 'never' ? 'devices.keyGivenOnce' : 'devices.keyGiven', { date: day(d.keyIssuedAt) })
                return (
                  <div key={d.deviceId} className={late ? 'bg-[color-mix(in_srgb,rgb(var(--state-warning-bg))_55%,rgb(var(--background-secondary)))]' : 'bg-background-secondary'}>
                    <div className="flex min-h-16 flex-wrap items-center gap-x-3.5 gap-y-1 py-2.5 pl-4 pr-1 md:flex-nowrap md:pr-2">
                      <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-background-tertiary text-text-secondary">
                        <Icon aria-hidden="true" className="h-5.5 w-5.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block text-base font-medium leading-5.5 text-text-primary">{d.label}</b>
                        {line && <small className="block text-phone-footnote leading-4.5 text-text-secondary">{line}</small>}
                      </span>
                      <span className="order-3 ml-13.5 flex basis-[calc(100%-3.375rem)] items-baseline gap-1.5 whitespace-nowrap text-sm leading-5 text-text-primary md:order-none md:ml-0 md:basis-auto md:flex-col md:items-end md:gap-0.5">
                        {late ? (
                          <>
                            <Mark tone="warning">{how_ === 'yesterday' ? t('devices.seen.sinceYesterday') : t('devices.seen.since', { date: day(d.lastSeenAt!) })}</Mark>
                            <small className="text-phone-footnote text-text-secondary">{t('devices.seen.last', { time: clock(d.lastSeenAt!), date: day(d.lastSeenAt!) })}</small>
                          </>
                        ) : (
                          <>
                            {how_ === 'now' ? <Mark tone="success">{t('devices.seen.now')}</Mark> : how_ === 'today' ? <span>{t('devices.seen.at', { time: clock(d.lastSeenAt!) })}</span> : null}
                            <small className="text-phone-footnote text-text-secondary">{given}</small>
                          </>
                        )}
                      </span>
                      <Menu>
                        <MenuButton aria-label={t('devices.moreFor', { name: d.label })} className={cn('grid h-10 w-10 flex-none place-items-center rounded-full text-text-secondary hover:bg-background-tertiary touch:h-11 touch:w-11', focusRing)}>
                          <Ellipsis aria-hidden="true" className="h-5 w-5" />
                        </MenuButton>
                        <MenuItems anchor="bottom end" className="z-40 min-w-44 rounded-xl border border-separator bg-background-elevated p-1 shadow-modal">
                          <MenuItem disabled={!online}>
                            <button type="button" className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-state-danger-fg data-[disabled]:opacity-45 data-[focus]:bg-background-tertiary" onClick={() => setPanel({ kind: 'revoke', device: d })}>
                              {t('devices.revoke.action')}
                            </button>
                          </MenuItem>
                        </MenuItems>
                      </Menu>
                    </div>
                    {late && <p className="m-0 -mt-1 pb-3 pl-[4.375rem] pr-4 text-sm leading-5 text-text-primary">{d.location ? t('devices.fixAt', { place: inSentence(d.location.split(',')[0]) }) : t('devices.fix')}</p>}
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </>
    )
  }

  return (
    <>
      <Frame action={addButton}>
        {body()}
        {/* The phone's Add sits in the dock; the empty page keeps no second one. */}
      </Frame>
      {panel?.kind === 'add' && (
        <AddPanel
          schoolId={schoolId}
          places={byPlace(read.data?.items ?? []).flatMap((p) => (p.place ? [p.place] : []))}
          onClose={() => setPanel(null)}
          onAdded={(device, deviceKey) => {
            setPanel({ kind: 'key', device, key: deviceKey })
            void queryClient.invalidateQueries({ queryKey: key })
          }}
        />
      )}
      {panel?.kind === 'key' && <KeyPanel device={panel.device} secret={panel.key} onClose={() => setPanel(null)} />}
      {panel?.kind === 'revoke' && (
        <RevokeAlert name={panel.device.label} busy={revoke.isPending} onCancel={() => setPanel(null)} onRevoke={() => revoke.mutate(panel.device)} />
      )}
    </>
  )
}

/** Words with their <b>bold</b> parts, as the translation marks them. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/<\/?b>/).map((part, i) => (i % 2 ? <b key={i} className="font-semibold text-text-primary">{part}</b> : part))}</>
}

function Mark({ tone, children }: { tone: 'success' | 'warning'; children: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.75 font-semibold', tone === 'success' ? 'text-state-success-fg' : 'text-state-warning-fg')}>
      <i aria-hidden="true" className={cn('h-2 w-2 rounded-full', tone === 'success' ? 'bg-[rgb(var(--state-success-mark))]' : 'bg-[rgb(var(--state-warning-mark))]')} />
      {children}
    </span>
  )
}

const KINDS = { card: 'rfid_card', qr: 'qr' } as const
const OTHER = '\u0000other'
const FIELD = 'w-full rounded-[var(--radius-sm)] border border-[rgb(var(--border-primary))] bg-background-secondary px-3 py-2 text-base text-text-primary focus:border-transparent focus:outline focus:outline-2 focus:outline-offset-0 focus:outline-[rgb(var(--tint))]'
const LABEL = 'mb-1.5 block text-phone-footnote font-semibold leading-4.5 text-text-secondary'

function AddPanel({ schoolId, places, onClose, onAdded }: { schoolId: string; places: string[]; onClose: () => void; onAdded: (device: AttendanceDevice, key: string) => void }) {
  const { t } = useTranslation('settings')
  const online = useOnlineStatus()
  const [name, setName] = useState('')
  const [choice, setChoice] = useState<string>()
  const [typed, setTyped] = useState('')
  const [kind, setKind] = useState<'card' | 'qr'>('card')
  const other = !places.length || choice === OTHER
  const location = (other ? typed : (choice ?? '')).trim()
  // The answer holds the key: nothing keeps it once this panel has handed it on.
  const save = useMutation({
    gcTime: 0,
    mutationFn: () => apiPost<{ device: AttendanceDevice; deviceKey: string }>(PATH, { schoolId, label: name.trim(), ...(location && { location }), accepts: [KINDS[kind]] }),
    onSuccess: ({ device, deviceKey }) => {
      save.reset()
      onAdded(device, deviceKey)
    },
    onError: (error) => showErrorToast(serverErrorMessage(error, t), error),
  })
  return (
    <Drawer
      open
      onClose={onClose}
      closeDisabled={save.isPending}
      title={<PanelTitle>{t('devices.add')}</PanelTitle>}
      closeLabel={t('devices.close')}
      presentation="auto"
      sheetHeight="auto"
      footer={
        <div className="flex w-full flex-col gap-3">
          <p className="ef-foot-sum">
            <Rich text={t('devices.panel.sum')} />
          </p>
          <Button variant="filled" size="lg" className="w-full" isLoading={save.isPending} disabled={!name.trim() || !online} onClick={() => save.mutate()}>
            <KeyRound aria-hidden="true" className="!size-5" />
            {t('devices.panel.submit')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="device-name" className={LABEL}>{t('devices.panel.name')}</label>
          <PlainInput id="device-name" className={FIELD} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <span id="device-where" className={LABEL}>{t('devices.panel.where')}</span>
          {places.length > 0 && (
            <ChoiceChips
              aria-labelledby="device-where"
              value={choice}
              onChange={setChoice}
              options={[...places.map((p) => ({ value: p, label: p.split(',')[0] })), { value: OTHER, label: <><Plus aria-hidden="true" className="h-5 w-5" />{t('devices.panel.elsewhere')}</> }]}
            />
          )}
          {other && <PlainInput aria-labelledby="device-where" className={cn(FIELD, places.length > 0 && 'mt-2')} maxLength={80} value={typed} onChange={(e) => setTyped(e.target.value)} />}
        </div>
        <div>
          <span className={LABEL}>{t('devices.panel.kind')}</span>
          <Segmented
            aria-label={t('devices.panel.kind')}
            className="w-full [&>*]:flex-1"
            value={kind}
            onChange={setKind}
            options={[{ value: 'card', label: t('devices.kind.card') }, { value: 'qr', label: t('devices.kind.qr') }]}
          />
          <span className="mt-1.5 block text-phone-footnote leading-5.5 text-text-secondary">{t('devices.panel.kindHelp')}</span>
        </div>
      </div>
    </Drawer>
  )
}

/** The drawing's panel heading (kit .panel-h h2). */
const PanelTitle = ({ children }: { children: string }) => <span className="ef-display block text-lg font-semibold leading-6.5">{children}</span>

/** The key, this once. Only its buttons close it, so a stray tap can't lose it. */
function KeyPanel({ device, secret, onClose }: { device: AttendanceDevice; secret: string; onClose: () => void }) {
  const { t, i18n } = useTranslation('settings')
  const timeZone = useSchoolSettings()?.timezone
  const [copiedAt, setCopiedAt] = useState<Date>()
  const [failed, setFailed] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret)
      setFailed(false)
      setCopiedAt(new Date())
    } catch {
      // Never log what was being copied.
      setFailed(true)
    }
  }
  const kind = device.accepts.includes('qr') ? 'qr' : 'card'
  const Icon = kind === 'qr' ? QrCode : IdCard
  const once = 'm-0 mb-3 flex items-start gap-2.5 text-sm leading-5 [&_svg]:mt-px [&_svg]:h-4.5 [&_svg]:w-4.5 [&_svg]:flex-none'
  return (
    <Drawer
      open
      onClose={onClose}
      closeDisabled
      showCloseButton={false}
      title={<PanelTitle>{t('devices.key.title', { name: inSentence(device.label) })}</PanelTitle>}
      presentation="auto"
      sheetHeight="auto"
      footer={
        copiedAt ? (
          <Button variant="filled" size="lg" className="w-full" onClick={onClose}>
            <Check aria-hidden="true" className="!size-5" />
            {t('devices.key.done')}
          </Button>
        ) : (
          <div className="flex w-full gap-2">
            <Button variant="gray" size="lg" className="flex-1" onClick={onClose}>{t('devices.close')}</Button>
            <Button variant="filled" size="lg" className="flex-[2]" onClick={() => void copy()}>
              <Copy aria-hidden="true" className="!size-5" />
              {t('devices.key.copy')}
            </Button>
          </div>
        )
      }
    >
      <div className="mb-3.5 flex items-center gap-3 rounded-[var(--radius-md)] bg-background-primary px-3.5 py-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-[10px] bg-background-tertiary text-text-secondary">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <span>
          <b className="block text-phone-subhead font-semibold text-text-primary">{device.label}</b>
          <small className="block text-phone-footnote text-text-secondary">{[t(`devices.kind.${kind}`), device.location, t('devices.key.addedNow')].filter(Boolean).join(' · ')}</small>
        </span>
      </div>
      <div className="mb-3.5 mt-1 rounded-[var(--radius-md)] bg-background-primary px-4 pb-3.5 pt-4.5 text-center shadow-[inset_0_0_0_1px_rgb(var(--separator))]">
        <div role="group" aria-label={t('devices.key.label')} data-clarity-mask="true" className="flex flex-wrap justify-center gap-x-3 gap-y-1.5 text-[1.3125rem] font-semibold leading-8 tracking-[.06em] text-text-primary [font-variant-numeric:tabular-nums_slashed-zero] md:text-2xl">
          {keyGroups(secret).map((group, i) => (
            <span key={i} className="border-b-[1.5px] border-separator px-0.5">{group}</span>
          ))}
        </div>
        <small className="mt-2.5 block text-phone-footnote leading-4.5 text-text-secondary">{t('devices.key.spaces')}</small>
      </div>
      {/* A live region, so the copy is announced; the drawing gives the line no role. */}
      <div aria-live="polite">
        {copiedAt && (
          <p className={cn(once, 'font-semibold text-state-success-fg')}>
            <CircleCheck aria-hidden="true" />
            <span>{t('devices.key.copied', { time: formatSchoolTime(copiedAt, { timeZone, language: i18n.language }) })}</span>
          </p>
        )}
      </div>
      {failed && <p role="alert" className="m-0 mb-3 text-sm leading-5 text-state-danger-fg">{t('devices.key.copyFailed')}</p>}
      <p className={cn(once, 'text-text-primary [&_svg]:text-text-secondary')}>
        <EyeOff aria-hidden="true" />
        <span>{t('devices.key.once')}</span>
      </p>
      <p className={cn(once, 'text-text-primary [&_svg]:text-text-secondary')}>
        <RefreshCw aria-hidden="true" />
        <span>{t('devices.key.lost')}</span>
      </p>
    </Drawer>
  )
}

/** C-7: two equal plain choices, the verb in danger text. */
function RevokeAlert({ name, busy, onCancel, onRevoke }: { name: string; busy: boolean; onCancel: () => void; onRevoke: () => void }) {
  const { t } = useTranslation('settings')
  const online = useOnlineStatus()
  const choice = cn('min-h-12 bg-transparent text-base leading-5.5 disabled:opacity-45', focusRing)
  return (
    <Dialog open role="alertdialog" onClose={() => !busy && onCancel()} className="fixed inset-0 z-50">
      <div className="ef-sheet-scrim" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-8">
        <DialogPanel className="w-full max-w-85 overflow-hidden rounded-2xl bg-background-elevated text-center shadow-modal">
          <DialogTitle className="ef-display mx-4.5 mb-1.5 mt-5 text-lg font-semibold leading-6 text-text-primary">{t('devices.revoke.title', { name: inSentence(name) })}</DialogTitle>
          <Description className="mx-4.5 mb-4.5 mt-0 text-sm leading-5 text-text-secondary">{t('devices.revoke.body')}</Description>
          <div className="grid grid-cols-2 border-t border-separator">
            <button type="button" className={cn(choice, 'text-[rgb(var(--tint))]')} onClick={onCancel} disabled={busy}>{t('devices.revoke.cancel')}</button>
            <button type="button" className={cn(choice, 'border-l border-separator font-semibold text-state-danger-fg')} onClick={onRevoke} disabled={busy || !online} aria-busy={busy || undefined}>{t('devices.revoke.action')}</button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  )
}
