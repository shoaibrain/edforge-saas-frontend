/**
 * The school's papers (design 2.0, documents/school-papers): the finding in one
 * sentence, the next 60 days as a runway with the same papers as rows, then the
 * school's own papers on a shelf with the open one beside it (rows on a phone).
 * Adding, renewing and deleting take `education-organizations:edit`, as the
 * server asks; everyone else reads what the catalog gives them.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { Check, ChevronDown, Lock, Upload } from 'lucide-react'
import type { DocumentActorRole } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolTime, localDigits, schoolDayOf, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace } from '@edforge/config/dock-place'
import { usePermissionCheck } from '@edforge/abac'
import { useRemoveSchoolDocument, useSchoolDocuments } from '@edforge/api-client/hooks'
import {
  DropSpot,
  Empty,
  ErrorState,
  Facts,
  FreshLine,
  List,
  LoadingState,
  NoAccess,
  OfflineLine,
  PageHead,
  PageSchoolLine,
  Preview,
  Reader,
  Row,
  Sheet,
  Shelf,
  Skeleton,
  SkeletonRows,
  Tile,
  across,
  cn,
  ratioOf,
  recordButton,
  refused,
  sending,
  useDevice,
  useDrop,
  useHigToast,
  useOnlineStatus,
  type DocStatus,
  type Face,
} from '@edforge/ui'
import { useSchoolPapers } from '../../hooks/useSchoolPapers'
import { useSchools } from '../../hooks/useSchools'
import { useUserName } from '../../hooks/useUserName'
import { finishRenewals, replacedBy, sendAgain, sendPaper, stopSending, usePaperSends, type PaperSend } from '../../lib/people/paper-sends'
import { daysLeft, WARN_DAYS } from '../../lib/people/staff-papers'
import {
  allDated,
  dueWithin,
  givesWay,
  mayAddSchool,
  mayChangeSchool,
  midSentence,
  paperDrawnAs,
  schoolShelf,
  type DuePaper,
  type SchoolKind,
  type SchoolPaper,
} from '../../lib/people/school-papers'
import { useConfirm } from '../people-ui/confirm'
import { KeptApart, OnFile, SendBox, type LookAct } from '../staff-papers/PaperLook'
import { useNoDock } from '../staff-papers/useNoDock'
import { AddSchoolPapers, RenewSchoolPaper, type NewSchoolPaper, type RenewedDraft } from './AddSchoolPapers'
import { PaperFace, Runway, StaffFace, type Pin } from './Runway'

/** The send store names whose papers by staff id; none means the school's own. */
const SCHOOL = ''
const TAKEN = 'application/pdf,image/jpeg,image/png'
/** A download address is signed for two minutes, so the list is read again before it runs out. */
const LINK_MS = 100_000
const CHECK_MS = 10_000
const MINUTE = 60_000
const LEAD = 'm-0 mb-1.5 max-w-[36ch] font-[family-name:var(--font-display)] text-2xl font-[650] leading-7.5 tracking-[-0.01em] text-text-primary phone:text-xl phone:leading-6.5'
const SECTION = 'mb-6 mt-4.5'
const HEAD = 'mx-1 mb-2 flex items-center justify-between gap-3'
const H2 = 'm-0 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5 text-text-primary'
const FOOT = 'mx-4 mb-0 mt-1.5 text-xs leading-4 text-text-tertiary'
const CARD = 'rounded-2xl bg-background-secondary'
const SPLIT = 'grid grid-cols-[minmax(0,1fr)_340px] items-start gap-6 touch:grid-cols-[minmax(0,1fr)_320px] touch:gap-5'
/** The drawing sets what to do about a failed send on its own line. */
const FAILED_BELOW = '[&_[role=alert]>b]:mb-1 [&_[role=alert]>b]:block'
/** A name's second line ("No end date", a renewed copy on its way) stands under the first. */
const TWO_LINES = '[&_.ed-cap_small]:whitespace-pre-line'

/** The school's own kinds, whose words are this page's; a staff member's kinds read as on their profile. */
const SCHOOL_LABELS: Record<string, true> = { school_registration: true, operating_licence: true, affiliation: true, tax_registration: true, fire_safety: true, building_permit: true, agreement: true, school_other: true }

type Shown = { id: string; send: PaperSend; paper?: undefined } | { id: string; paper: SchoolPaper; send?: undefined }

export function SchoolPapers({ schoolId, roles }: { schoolId: string; roles: readonly DocumentActorRole[] }) {
  const { t, i18n } = useTranslation('people')
  const { t: common } = useTranslation('common')
  const date = useSchoolDate()
  const online = useOnlineStatus()
  const device = useDevice()
  const phone = device === 'phone'
  const touch = device !== 'desktop'
  const navigate = useNavigate()
  const client = useQueryClient()
  const toast = useHigToast()
  const { ask, sheet } = useConfirm()
  const data = useSchoolPapers(schoolId, roles)
  const { own, leads } = data
  const remove = useRemoveSchoolDocument(schoolId)
  const sends = usePaperSends(schoolId, SCHOOL)
  const school = useSchools().schools.find((s) => s.schoolId === schoolId)?.name
  const [readAt, setReadAt] = useState(() => Date.now())
  const [picked, setPicked] = useState<string>()
  const [reading, setReading] = useState<{ documentId: string; staffId?: string }>()
  const [closed, setClosed] = useState<string>()
  const [adding, setAdding] = useState<File[]>()
  const [renewing, setRenewing] = useState<{ old: SchoolPaper; file: File }>()
  const picker = useRef<HTMLInputElement>(null)
  const pickFor = useRef<SchoolPaper | undefined>(undefined)
  const shelf = useRef<HTMLDivElement>(null)
  const look = useRef<HTMLElement>(null)
  // A staff member's copy is read only when one of their rows is opened.
  const theirs = useSchoolDocuments(schoolId, { staffId: reading?.staffId })

  const n = (v: number) => localDigits(v, i18n.language)
  const today = date.today
  const papers = own.data?.items
  // The drawing gives the principal and vice principal these; the server does only to who holds the permission.
  const permitted = usePermissionCheck()({ action: 'edit', resource: 'education-organizations', schoolId })
  const kinds = permitted ? mayAddSchool(roles) : []
  const edit = kinds.length > 0
  const mayChange = (type: string) => permitted && mayChangeSchool(type, roles)
  // A paper already waits for the internet: another may wait with it, and its own line says why.
  const waiting = !online && sends.some((s) => s.step === 'waiting')
  const canAdd = online || waiting

  useEffect(() => {
    if (papers) setReadAt(Date.now())
  }, [papers])
  const checking = papers?.some((p) => p.status === 'scanning')
  const { refetch } = own
  useEffect(() => {
    if (!papers || !online) return
    const timer = setInterval(refetch, checking ? CHECK_MS : LINK_MS)
    return () => clearInterval(timer)
  }, [papers, checking, online, refetch])

  // The address of a picture changes at every read; the one already shown stays while it still opens, so nothing loads twice.
  const pictures = useRef(new Map<string, { url: string; at: number }>())
  const pictureOf = (paper: SchoolPaper) => {
    if (!paper.fileType.startsWith('image/') || !paper.downloadUrl) return undefined
    const held = pictures.current.get(paper.documentId)
    if (held && readAt - held.at < LINK_MS) return held.url
    pictures.current.set(paper.documentId, { url: paper.downloadUrl, at: readAt })
    return paper.downloadUrl
  }

  // A renewed paper whose check ended while EdForge was closed still has its old one beside it.
  const told = useRef(false)
  useEffect(() => {
    if (!papers || !edit || !online) return
    void finishRenewals(schoolId, SCHOOL, papers, client).then((all) => {
      if (!all && !told.current) toast({ message: t('staffPapers.stillThere') })
      told.current = !all
    })
  }, [papers, edit, online, schoolId, client, toast, t])

  const gives = (p: SchoolPaper) => givesWay(p, papers ?? [], replacedBy(p.documentId), today)

  const onShelf = schoolShelf(papers ?? []).filter((p) => !sends.some((s) => s.documentId === p.documentId))
  const replaced = new Set((papers ?? []).filter((p) => p.status === 'ready').flatMap((p) => replacedBy(p.documentId)))
  const dated = leads ? allDated({ expiring: data.expiring, credentials: data.credentials, staffIds: new Set(data.staff.keys()), replaced, today }) : []
  const due = dueWithin(dated)
  const shown: Shown[] = [...sends.map((send) => ({ id: `send-${send.id}`, send })), ...onShelf.map((paper) => ({ id: paper.documentId, paper }))]
  const loading = own.state === 'loading' || data.waiting
  const nothing = !!papers && !loading && !data.failed && shown.length === 0 && due.length === 0

  const choose = (old?: SchoolPaper) => {
    pickFor.current = old
    if (picker.current) picker.current.multiple = !old
    picker.current?.click()
  }
  const take = (files: File[]) => {
    const old = pickFor.current
    if (!files.length) return
    if (!old) return setAdding(files)
    const why = refused(files[0]!, common)
    if (why) return toast({ message: why })
    setRenewing({ old, file: files[0]! })
  }

  const dropping = useDrop({
    root: shelf,
    off: () => !edit || !online || !!adding || !!renewing || !!reading,
    onPut: (files) => setAdding([...files]),
  })

  const inDock = edit && own.state === 'ready' && !loading && !(device === 'ipad' && nothing) && !(phone && !canAdd)
  useDockPlace({
    shape: 'record',
    // A page of its own to the dock, whose one job is Add a paper.
    kind: 'School papers',
    self: false,
    ...(inDock && { jobs: { 'Add a paper': { onPress: () => choose(), label: t('staffPapers.addPaper'), icon: Upload, phoneGlyph: true, enabled: canAdd, style: device === 'ipad' ? 'create' : 'filled' } } }),
    back: { label: t('staffPapers.today'), href: '/home' },
  })

  const add = (list: NewSchoolPaper[]) => {
    // The last sent stands first, so the files are sent from the end.
    for (const { file, kind, expiresOn } of [...list].reverse()) sendPaper({ schoolId, staffId: SCHOOL, file, details: { documentType: kind, ...(expiresOn && { expiresOn }) }, replaces: [] }, client)
    setAdding(undefined)
    setPicked(undefined)
    setClosed(undefined)
  }
  const renew = ({ number, expiresOn }: RenewedDraft) => {
    if (!renewing) return
    const { old, file } = renewing
    sendPaper(
      {
        schoolId,
        staffId: SCHOOL,
        file,
        details: { documentType: old.documentType as SchoolKind, ...(old.documentTitle && { documentTitle: old.documentTitle }), ...(number && { issuerDocumentIdentificationCode: number }), expiresOn },
        replaces: [old.documentId],
      },
      client,
    )
    setRenewing(undefined)
    setPicked(undefined)
    setClosed(undefined)
  }

  const kindName = (type: string, title?: string) =>
    title ?? (type in SCHOOL_LABELS ? t(`schoolPapers.kinds.${type === 'school_other' ? 'other' : type}`) : t(`staffProfile.paperKinds.${type === 'staff_other' ? 'other' : type}`, { defaultValue: t('staffProfile.paperKinds.other') }))
  const paperName = (p: SchoolPaper) => kindName(p.documentType, p.documentTitle)
  const staffName = (r: DuePaper) => {
    const person = data.staff.get(r.staffId!)
    return person ? [person.firstName, person.lastSurname].filter(Boolean).join(' ') : (r.ownerName ?? '')
  }
  const dueName = (r: DuePaper) => kindName(r.type, r.title)
  const dueKind = (r: DuePaper) => (r.teaching ? 'teaching' : paperDrawnAs(r.type))
  /** "The registration certificate" or "Robert Turner’s driver’s license". */
  const subject = (r: DuePaper) =>
    r.staffId ? t('schoolPapers.lead.person', { name: staffName(r), paper: midSentence(dueName(r)) }) : t('schoolPapers.lead.school', { paper: midSentence(dueName(r)) })
  const monthDay = (day: string) => date.format(day, 'monthDay')
  const medium = (day: string) => date.format(day, 'medium')
  /** A day within the year ahead reads without its year. */
  const shortDay = (day: string) => {
    const left = daysLeft({ expiresOn: day }, today)!
    return left > WARN_DAYS && day.slice(0, 4) !== today.slice(0, 4) ? medium(day) : monthDay(day)
  }
  const ranAgo = (days: number) => t('staffPapers.ranOut', { count: -days, n: n(-days) })
  const leftWords = (days: number) => (days === 0 ? t('staffPapers.when.today') : t('staffPapers.when.in', { count: days, n: n(days) }))
  const dueStatus = (days: number): DocStatus => (days < 0 ? { text: ranAgo(days), tone: 'danger' } : { text: leftWords(days), ...(days <= 30 && { tone: 'warning' }) })

  // ── The finding, in one sentence ─────────────────────────────────────────
  const lead = () => {
    if (!leads) return onShelf[0] && t('schoolPapers.lead.onFile', { paper: paperName(onShelf[0]) })
    if (data.failed) return undefined
    if (!due.length) return t('schoolPapers.lead.none')
    const out = due.filter((r) => r.days < 0)
    const soon = due.filter((r) => r.days >= 0)
    const last = soon.at(-1)
    const more = t('schoolPapers.lead.more', { count: soon.length, n: n(soon.length) })
    if (!last) {
      return out.length === 1
        ? t('schoolPapers.lead.out', { subject: subject(out[0]!), ago: t('schoolPapers.lead.ago', { count: -out[0]!.days, n: n(-out[0]!.days) }) })
        : t('schoolPapers.lead.manyOut', { count: out.length, n: n(out.length) })
    }
    const by = monthDay(last.expiresOn)
    if (out.length === 1) return t('schoolPapers.lead.outAndMore', { subject: subject(out[0]!), ago: t('schoolPapers.lead.ago', { count: -out[0]!.days, n: n(-out[0]!.days) }), more, date: by })
    if (out.length > 1) return t('schoolPapers.lead.manyOutAndMore', { count: out.length, n: n(out.length), more, date: by })
    const first = soon[0]!
    return soon.length === 1
      ? t('schoolPapers.lead.one', { subject: subject(first), date: monthDay(first.expiresOn) })
      : t('schoolPapers.lead.soon', { count: soon.length, n: n(soon.length), date: by, subject: subject(first), first: monthDay(first.expiresOn) })
  }

  // ── A paper on its way in ────────────────────────────────────────────────
  const say = (s: PaperSend) =>
    sending(s.step, { pct: s.pct, who: t('schoolPapers.whose'), at: device === 'desktop' ? 'computer' : device, pages: s.picture ? [{ small: s.picture }] : undefined }, common)
  const slow = (p: SchoolPaper) => Date.now() - Date.parse(p.uploadedAt) > MINUTE
  /** A file someone else sent, still with the safety check. */
  const sayChecking = (p: SchoolPaper) => sending(slow(p) ? 'slow' : 'checking', { who: t('schoolPapers.whose') }, common)
  /** What the row of a paper being renewed says about the new copy. */
  const renewal = (documentId: string | undefined) => {
    if (!documentId) return undefined
    const send = sends.find((s) => s.replaces.includes(documentId))
    if (send) return t(`schoolPapers.renewedCopy.${send.step === 'slow' ? 'checking' : send.step}`)
    const copy = papers?.some((p) => p.status === 'scanning' && gives(p)?.documentId === documentId)
    return copy ? t('schoolPapers.renewedCopy.checking') : undefined
  }

  // ── The shelf ────────────────────────────────────────────────────────────
  const typeOf = (x: Shown) => (x.send ? x.send.details.documentType : x.paper.documentType)
  const nameOfShown = (x: Shown) => {
    const plain = x.send ? kindName(x.send.details.documentType, x.send.details.documentTitle) : paperName(x.paper)
    const renewed = x.send ? x.send.replaces.length > 0 : x.paper.status !== 'ready' && !!gives(x.paper)
    return renewed ? t('staffPapers.renewedName', { paper: plain }) : plain
  }
  const faceOf = (x: Shown): Face => {
    if (x.send) return say(x.send).face
    if (x.paper.status === 'quarantined') return { is: 'private' }
    if (x.paper.status === 'scanning') return sayChecking(x.paper).face
    const picture = pictureOf(x.paper)
    return { is: 'ready', pages: picture ? [{ small: picture }] : [] }
  }
  const runsOut = (p: SchoolPaper): DocStatus | undefined => {
    const left = daysLeft(p, today)
    if (left === undefined) return undefined
    const day = shortDay(p.expiresOn!)
    if (left < 0) return { text: t('schoolPapers.ranOutOn', { date: day }), tone: 'danger' }
    return { text: t('staffPapers.runsOutOn', { date: day }), ...(left <= 30 && { tone: 'warning' }) }
  }
  const statusOf = (x: Shown): DocStatus | undefined => {
    if (x.send) return say(x.send).status
    if (x.paper.status === 'quarantined') return { text: t('staffPapers.apart.status'), tone: 'danger' }
    return x.paper.status === 'scanning' ? sayChecking(x.paper).status : runsOut(x.paper)
  }
  const added = (p: SchoolPaper) => medium(schoolDayOf(p.uploadedAt) ?? p.uploadedAt)
  const noEnd = (p: SchoolPaper) => (p.expiresOn ? undefined : t('schoolPapers.noEnd'))
  // A row's name: what pressing it does, then the words on it.
  const opens = (...words: (string | undefined)[]) => t('schoolPapers.openRow', { what: words.filter(Boolean).join(', ') })

  const sel = shown.find((x) => x.id === picked) ?? shown[0]
  const uploader = useUserName(sel?.paper?.uploadedBy ?? (reading && !reading.staffId ? papers?.find((p) => p.documentId === reading.documentId)?.uploadedBy : undefined))

  // ── One paper, opened ────────────────────────────────────────────────────
  const drop = async (p: SchoolPaper) => {
    const ok = await ask({ title: t('staffPapers.delete.title', { paper: midSentence(paperName(p)) }), body: t('schoolPapers.delete.body'), confirmLabel: t('staffPapers.delete.yes'), cancelLabel: t('staffPapers.delete.keep'), tone: 'danger' })
    if (!ok) return
    try {
      await remove.mutateAsync(p.documentId)
      setPicked(undefined)
      toast({ message: t('staffPapers.delete.done', { paper: paperName(p) }) })
    } catch {
      toast({ message: t('staffPapers.delete.failed') })
    }
  }
  const factsOf = (p: SchoolPaper, by?: string) => {
    const left = daysLeft(p, today)
    const facts: [string, ReactNode][] = []
    if (p.issuerDocumentIdentificationCode) facts.push([t('staffPapers.facts.number'), <span key="no" data-clarity-mask="true">{p.issuerDocumentIdentificationCode}</span>])
    facts.push([t('staffPapers.facts.runsOut'), p.expiresOn && left !== undefined ? [medium(p.expiresOn), left < 0 ? ranAgo(left) : leftWords(left)].join(' · ') : t('schoolPapers.noEnd')])
    facts.push([t('staffPapers.facts.added'), [added(p), by].filter(Boolean).join(' · ')])
    return facts
  }
  const openPaper = (p: SchoolPaper, staffId?: string) => {
    if (p.status !== 'ready') return
    // There is no picture of a PDF's pages to show here, so the file itself opens.
    if (!phone && !pictureOf(p) && p.downloadUrl) window.open(p.downloadUrl, '_blank', 'noopener')
    else setReading({ documentId: p.documentId, staffId })
  }
  const openDue = (r: DuePaper) => {
    // A licence with no copy on file is added on the person's own papers.
    if (r.staffId && !r.documentId) return void navigate({ to: '/staff/$staffId', params: { staffId: r.staffId }, search: { state: 'papers' } } as never)
    if (r.staffId) return setReading({ documentId: r.documentId!, staffId: r.staffId })
    const paper = papers?.find((p) => p.documentId === r.documentId)
    if (paper) openPaper(paper)
  }
  const about = (x: Shown) => {
    if (x.send) {
      const s = x.send
      return (
        <div className={FAILED_BELOW}>
          <SendBox say={say(s)} moving={s.step === 'checking'} onAct={(act) => (act === 'again' ? sendAgain(s.id, client) : stopSending(s.id))} />
        </div>
      )
    }
    const p = x.paper
    const mine = mayChange(p.documentType)
    if (p.status === 'scanning') return <SendBox say={sayChecking(p)} moving={!slow(p)} onAct={() => undefined} />
    if (p.status === 'quarantined') {
      const old = gives(p)
      const acts: LookAct[] = mine && online ? [...(old ? [{ label: t('staffPapers.apart.again'), icon: 'upload' as const, onPress: () => choose(old) }] : []), { label: t('staffPapers.apart.delete'), icon: 'delete', onPress: () => void drop(p) }] : []
      return <KeptApart stays={old ? t('staffPapers.apart.stays', { paper: t('staffPapers.copy'), date: monthDay(old.expiresOn!) }) : undefined} acts={acts} />
    }
    const acts: LookAct[] = mine
      ? [...(p.expiresOn ? [{ label: t('staffPapers.renewCopy'), icon: 'upload' as const, onPress: () => choose(p) }] : []), { label: t('staffPapers.delete.act'), icon: 'delete' as const, off: !online, onPress: () => void drop(p) }]
      : []
    return (
      <>
        <OnFile facts={factsOf(p, uploader)} href={p.downloadUrl} onOpen={() => openPaper(p)} acts={acts} />
        {!leads && (
          <p className="m-0 mt-3.5 flex items-start gap-2.5 text-phone-footnote leading-4.5 text-text-secondary">
            <Lock aria-hidden="true" className="mt-px size-4 flex-none stroke-[1.75] text-text-tertiary" />
            <span>{t('schoolPapers.readOnly')}</span>
          </p>
        )}
      </>
    )
  }

  // ── Around the page ──────────────────────────────────────────────────────
  const title = t('schoolPapers.title')
  const addButton = (look?: 'gray') => (
    <button
      type="button"
      className={cn(look ? recordButton.gray : recordButton.filled, nothing ? 'mt-6' : 'translate-y-0.5', 'touch:min-h-11 touch:text-base touch:leading-[1.4] disabled:opacity-45')}
      disabled={!canAdd}
      aria-describedby={canAdd ? undefined : 'school-papers-offline'}
      onClick={() => choose()}
    >
      <Upload aria-hidden="true" />
      {t('staffPapers.addPaper')}
    </button>
  )
  const frame = (body: ReactNode, actions?: ReactNode) => (
    <>
      {/* An iPad's dock carries Add a paper; behind the renew panel, which has no dock, the head does. */}
      <PageHead title={title} sub={touch ? undefined : school} actions={phone || (touch && !renewing) ? undefined : actions} className="[&>div]:items-end" />
      <PageSchoolLine className={device === 'ipad' ? '[&>button]:-mt-5' : 'phone:[&>button]:-mt-2.25'} />
      {touch && <p className={cn('text-text-secondary', phone ? 'mb-4.25 mt-1.25 text-phone-subhead leading-5.5' : 'mb-5.5 mt-1 text-sm leading-5')}>{school}</p>}
      {body}
      <input
        ref={picker}
        type="file"
        accept={TAKEN}
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          take(files)
        }}
      />
      {adding && <AddSchoolPapers files={adding} kinds={kinds} onClose={() => setAdding(undefined)} onAdd={add} />}
      {renewing && <RenewSchoolPaper key={renewing.old.documentId} old={renewing.old} name={paperName(renewing.old)} file={renewing.file} onChangeFile={() => choose(renewing.old)} onClose={() => setRenewing(undefined)} onAdd={renew} />}
      {sheet}
    </>
  )

  if (own.state === 'refused') return <NoAccess page={title} />
  if (own.state === 'off') {
    return frame(
      <div role="status" className={cn(CARD, 'max-w-140 px-6 py-7 text-phone-subhead leading-5.5 text-text-secondary')}>
        <b className="mb-1 block font-semibold text-text-primary">{t('schoolPapers.off.title')}</b>
        {t('schoolPapers.off.text')}
      </div>,
    )
  }
  if (loading) return frame(<PageLoading phone={phone} label={t('schoolPapers.loading')} />)
  if (!papers) return frame(<ErrorState title={t('schoolPapers.error')} onRetry={refetch} />)

  const tall = phone ? Math.round(across(2, 28) / ratioOf('form')) : device === 'ipad' ? 140 : 160

  const emptyShelf = (action?: ReactNode) => (
    <Empty
      title={t('schoolPapers.empty.title')}
      text={t('schoolPapers.empty.text')}
      places={(['school_registration', 'tax_registration', 'fire_safety'] as const).map((kind) => (
        <Tile
          key={kind}
          doc={kind}
          kind={paperDrawnAs(kind)}
          size={{ h: tall }}
          face={{ is: 'blank' }}
          name={t(`schoolPapers.usual.${kind}`)}
          still={!edit || !online}
          aim={dropping.aimed === kind}
          onAdd={() => choose()}
        />
      ))}
      action={action}
    />
  )

  if (nothing) {
    return frame(
      <div ref={shelf} className="ef-papers mt-1.5 pl-1.25">
        {emptyShelf(edit && !phone ? addButton() : undefined)}
        {!online && edit && <p id="school-papers-offline" className="mt-3 text-phone-footnote leading-4.5 text-text-secondary">{t('staffPapers.addOffline')}</p>}
      </div>,
    )
  }

  // ── Runs out soon ────────────────────────────────────────────────────────
  const pins: Pin[] = due.map((r) => ({
    id: r.id,
    days: r.days,
    name: r.staffId ? `${dueName(r)}, ${staffName(r)}` : dueName(r),
    face: r.staffId ? <StaffFace name={staffName(r)} photoUrl={data.staff.get(r.staffId)?.photoUrl} /> : <PaperFace kind={dueKind(r)} />,
  }))
  const monthOf = (day: string) => date.format(day, 'monthDayLong').replace(/[\p{Nd}\s,]+/gu, '')
  const ticks = [
    { days: 0, label: t('schoolPapers.runway.today', { date: monthDay(today) }) },
    { days: 30, label: monthOf(addIsoDays(today, 30)) },
    { days: 59, label: monthOf(addIsoDays(today, 59)) },
  ]
  const runway = (className: string) => <Runway pins={pins} ticks={ticks} className={className} label={t('schoolPapers.runway.label', { date: monthDay(today), count: due.length, n: n(due.length) })} />
  const dueLine = (r: DuePaper) => {
    if (r.staffId) {
      const name = staffName(r)
      const bus = r.type === 'licence' ? data.busOf(r.staffId) : undefined
      return bus ? t('schoolPapers.drives', { name, bus }) : [name, r.issuer].filter(Boolean).join(' · ')
    }
    return renewal(r.documentId) ?? ''
  }
  const nextOut = () => {
    const later: { day: string; words: string }[] = [
      ...dated.filter((r) => r.days > WARN_DAYS).map((r) => ({ day: r.expiresOn, words: subject(r) })),
      ...onShelf.filter((p) => p.status === 'ready' && (daysLeft(p, today) ?? 0) > WARN_DAYS).map((p) => ({ day: p.expiresOn!, words: t('schoolPapers.lead.school', { paper: midSentence(paperName(p)) }) })),
    ].sort((a, b) => a.day.localeCompare(b.day))
    const next = later[0]
    return next && <p className="m-0 px-5.5 pb-4 pt-1 text-sm leading-5 text-text-secondary">{t('schoolPapers.nextOut', { paper: midSentence(next.words), date: medium(next.day) })}</p>
  }
  const dueSection = leads && (
    <section className={SECTION}>
      <div className={HEAD}>
        <h2 className={H2}>{t('schoolPapers.soon')}</h2>
        <WindowPill />
      </div>
      {data.failed ? (
        // Half a runway would say nothing else runs out.
        <ErrorState size="inline" title={t('schoolPapers.error')} onRetry={data.retry} />
      ) : due.length ? (
        <>
          {runway('rounded-t-2xl shadow-raised dark:shadow-none')}
          <div className={cn(CARD, TWO_LINES, 'rounded-t-none border-0 border-t border-solid border-separator px-4')}>
            <List>
              {due.map((r) => (
                <Row key={r.id} kind={dueKind(r)} face={{ is: 'ready', pages: [] }} name={dueName(r)} line={dueLine(r) || undefined} end={monthDay(r.expiresOn)} status={dueStatus(r.days)} label={opens(dueName(r), dueLine(r), monthDay(r.expiresOn), dueStatus(r.days).text)} pic={!phone} onOpen={() => openDue(r)} />
              ))}
            </List>
          </div>
          <p className={FOOT}>{t('schoolPapers.onlyOnFile')}</p>
        </>
      ) : (
        <div className={CARD}>
          {runway('rounded-t-2xl')}
          {nextOut()}
        </div>
      )}
    </section>
  )

  const shelfSection = (
    <section className={SECTION}>
      <div className={HEAD}>
        <h2 className={H2}>{t(leads ? 'schoolPapers.own' : 'schoolPapers.canOpen')}</h2>
      </div>
      {shown.length === 0 ? (
        <div ref={shelf} className="ef-papers pl-1.25">
          {emptyShelf()}
        </div>
      ) : phone ? (
        <div ref={shelf} className={cn(CARD, TWO_LINES, 'px-4')}>
          <List>
            {shown.map((x) => (
              <Row
                key={x.id}
                kind={paperDrawnAs(typeOf(x))}
                face={faceOf(x)}
                name={nameOfShown(x)}
                line={x.send || x.paper.status === 'scanning' ? undefined : noEnd(x.paper)}
                status={statusOf(x)}
                label={opens(nameOfShown(x), x.send || x.paper.status === 'scanning' ? undefined : noEnd(x.paper), statusOf(x)?.text)}
                pic
                onOpen={() => {
                  if (x.send || x.paper.status !== 'ready') return setPicked(x.id)
                  openPaper(x.paper)
                }}
              />
            ))}
          </List>
        </div>
      ) : (
        <div ref={shelf} className={cn('ef-papers mt-1.5 pl-1.25', TWO_LINES)}>
          <Shelf label={title}>
            {dropping.dropping && dropping.aimed !== null && <DropSpot count={dropping.count} aimed={dropping.aimed === 'spot'} h={tall} />}
            {shown.map((x) => (
              <Tile
                key={x.id}
                doc={x.id}
                kind={paperDrawnAs(typeOf(x))}
                size={{ h: tall }}
                face={faceOf(x)}
                run={x.send?.step === 'checking' || x.paper?.status === 'scanning'}
                name={nameOfShown(x)}
                line={x.send || x.paper.status === 'scanning' ? undefined : [added(x.paper), noEnd(x.paper)].filter(Boolean).join('\n')}
                status={statusOf(x)}
                current={x === sel}
                onOpen={() => {
                  if (x !== sel || x.send || x.paper.status !== 'ready') return setPicked(x.id)
                  openPaper(x.paper)
                }}
              />
            ))}
          </Shelf>
        </div>
      )}
      {!leads && <p className={cn(FOOT, 'mt-3')}>{t('schoolPapers.keptByOffice')}</p>}
    </section>
  )

  const leadWords = lead()
  const main = (
    <div className="min-w-0">
      {leadWords && <p className={LEAD}>{leadWords}</p>}
      {!online && !waiting ? (
        <>
          <OfflineLine offline savesHere={false} asOf={formatSchoolTime(new Date(readAt), { language: i18n.language })} className="mb-2" />
          {edit && <p id="school-papers-offline" className="-mt-0.5 mb-2 text-phone-footnote leading-4.5 text-text-secondary">{t('staffPapers.addOffline')}</p>}
        </>
      ) : (
        // Says "offline" itself, so the frame keeps its own banner back.
        <div data-page-offline={waiting || undefined}>
          <FreshLine asOf={readAt} className="mb-2" />
        </div>
      )}
      {own.stale && online && <ErrorState size="inline" className="mb-4.5" title={t('staffPapers.stale')} onRetry={refetch} />}
      {dueSection}
      {shelfSection}
    </div>
  )

  // On a phone a file that needs someone stands over the page until it is closed.
  const top = shown[0]
  const needs = phone && top && top.id !== closed && !adding && !renewing ? top : undefined
  const asSheet = needs && (needs.send ? ['waiting', 'failed'].includes(needs.send.step) : needs.paper.status === 'quarantined' && edit) ? needs : undefined
  const sheetFor = asSheet ?? (phone && picked ? shown.find((x) => x.id === picked && (x.send || x.paper.status !== 'ready')) : undefined)

  const readList = reading?.staffId ? theirs.data?.items : papers
  const openOne = reading && readList?.find((p) => p.documentId === reading.documentId)
  const openOwner = reading?.staffId ? data.staff.get(reading.staffId) : undefined
  const openMeta = openOwner ? [openOwner.firstName, openOwner.lastSurname].filter(Boolean).join(' ') : school
  const openFace: Face | undefined = openOne && { is: 'ready', pages: pictureOf(openOne) ? [{ small: pictureOf(openOne)! }] : [] }

  // A phone has no paper beside the shelf, so the one way to renew a paper stands under its facts.
  const renewAct = (p: SchoolPaper) =>
    phone && !reading?.staffId && p.expiresOn && mayChange(p.documentType) ? (
      <div className="ed-acts">
        <button
          type="button"
          className="ef-btn plain"
          onClick={() => {
            setReading(undefined)
            choose(p)
          }}
        >
          <Upload className="ef-ico" strokeWidth={1.75} aria-hidden="true" />
          {t('staffPapers.renewCopy')}
        </button>
      </div>
    ) : null

  const selKind = sel && paperDrawnAs(typeOf(sel))
  return frame(
    <>
      {phone || !sel || !selKind ? (
        main
      ) : (
        <div className={SPLIT}>
          {main}
          <aside ref={look} aria-label={nameOfShown(sel)} className="sticky top-6 rounded-2xl bg-background-secondary p-5 shadow-raised dark:border dark:border-solid dark:border-separator dark:p-4.75 dark:shadow-none">
            <div className="mb-4.5 flex justify-center">
              <Preview kind={selKind} face={faceOf(sel)} run={sel.send?.step === 'checking'} size={ratioOf(selKind) > 1 ? { w: device === 'ipad' ? 278 : 298 } : { h: device === 'ipad' ? 230 : 260 }} />
            </div>
            <h2 className={H2}>{nameOfShown(sel)}</h2>
            {about(sel)}
          </aside>
        </div>
      )}
      {sheetFor && (
        <PaperSheet
          title={nameOfShown(sheetFor)}
          closeLabel={t('staffPapers.add.close')}
          onClose={() => {
            setClosed(sheetFor.id)
            setPicked(undefined)
          }}
        >
          {sheetFor.send && (
            <div className="mb-4.5 flex justify-center">
              <Preview kind={paperDrawnAs(typeOf(sheetFor))} face={faceOf(sheetFor)} size={{ h: 260 }} />
            </div>
          )}
          {about(sheetFor)}
        </PaperSheet>
      )}
      {openOne && openFace && (
        <Reader
          docs={[{ kind: paperDrawnAs(openOne.documentType), face: openFace, title: paperName(openOne), meta: openMeta, side: <><h2>{paperName(openOne)}</h2><Facts facts={factsOf(openOne, reading?.staffId ? undefined : uploader)} />{renewAct(openOne)}</> }]}
          from={() => shelf.current}
          onClose={() => setReading(undefined)}
          onDownload={openOne.downloadUrl ? () => window.open(openOne.downloadUrl, '_blank', 'noopener') : undefined}
        />
      )}
    </>,
    edit && !loading ? addButton(renewing ? 'gray' : undefined) : undefined,
  )
}

/** How far ahead the runway looks, as drawn: one choice. */
function WindowPill() {
  const { t } = useTranslation('people')
  const words = t('schoolPapers.window.value')
  return (
    <Listbox value="60">
      <div className="relative">
        <ListboxButton
          aria-label={t('schoolPapers.window.label')}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 bg-background-secondary pe-3 ps-3.5 text-sm font-medium leading-5.5 text-text-primary shadow-[inset_0_0_0_0.5px_rgb(var(--separator))] hover:bg-background-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--tint))] touch:h-11"
        >
          {words}
          <ChevronDown strokeWidth={1.75} className="size-4" aria-hidden="true" />
        </ListboxButton>
        <ListboxOptions anchor="bottom end" className="z-50 w-max rounded-xl border border-solid border-[rgb(var(--border-primary))] bg-[rgb(var(--background-elevated))] p-1 shadow-popover [--anchor-gap:4px] focus:outline-none">
          <ListboxOption value="60" className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-text-primary data-[focus]:bg-background-tertiary">
            <Check className="size-4" aria-hidden="true" />
            {words}
          </ListboxOption>
        </ListboxOptions>
      </div>
    </Listbox>
  )
}

function PaperSheet(props: { title: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  useNoDock(true)
  return <Sheet open {...props} />
}

/** The page's own shape while the papers are read. */
function PageLoading({ phone, label }: { phone: boolean; label: string }) {
  const left = (
    <div>
      <Skeleton className="mb-4 h-30 w-full rounded-2xl" />
      <SkeletonRows rows={phone ? 7 : 9} kind="people" />
    </div>
  )
  return (
    <LoadingState label={label} size="inline" delayMs={0}>
      <Skeleton className="mb-5.5 h-6.5 w-[52%] rounded-[6px]" />
      {phone ? (
        left
      ) : (
        <div className={SPLIT}>
          {left}
          <Skeleton className="h-95 w-full rounded-2xl" />
        </div>
      )}
    </LoadingState>
  )
}
