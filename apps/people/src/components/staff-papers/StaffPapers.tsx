/**
 * A staff member's papers (design 2.0, documents/staff-papers), one level down
 * from their profile (`?state=papers`): the paper that runs out first leads,
 * the shelf shows every paper the reader may see, and the open one stands
 * beside it (on a phone a tap opens the reader). Leaders add, renew and
 * delete; the person reads their own and asks the office for the rest.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolTime, localDigits, schoolDayOf, useSchoolDate } from '@edforge/date-utils'
import { useDockPlace, type DockBack } from '@edforge/config/dock-place'
import { useRemoveSchoolDocument, useSchoolDocuments } from '@edforge/api-client/hooks'
import {
  Avatar,
  DropSpot,
  Empty,
  ErrorState,
  Facts,
  FreshLine,
  LoadingState,
  NoAccess,
  OfflineLine,
  PageHead,
  PageSchoolLine,
  Preview,
  Reader,
  Shelf,
  Sheet,
  Skeleton,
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
  type Face,
} from '@edforge/ui'
import type { DocumentActorRole } from '@aibrains/shared-types'
import { useConfirm } from '../people-ui/confirm'
import {
  daysLeft,
  drawnAs,
  mayAdd,
  mayChange,
  onShelf,
  paperToRenew,
  finishRenewals,
  replacedBy,
  sendAgain,
  sendPaper,
  stopSending,
  tileSize,
  usePaperSends,
  WARN_DAYS,
  type PaperKind,
  type PaperSend,
  type StaffPaper,
} from '../../lib/people'
import { AddPaper, type PaperDraft } from './AddPaper'
import { KeptApart, OnFile, SendBox, type LookAct } from './PaperLook'
import { useNoDock } from './useNoDock'

const TAKEN = 'application/pdf,image/jpeg,image/png'
/** A download address is signed for two minutes, so the list is read again before it runs out. */
const LINK_MS = 100_000
const CHECK_MS = 10_000
const MINUTE = 60_000
const LEAD = 'm-0 mb-1.5 max-w-[34ch] font-[family-name:var(--font-display)] text-2xl font-[650] leading-7.5 tracking-[-0.01em] text-text-primary phone:text-xl phone:leading-6.5'

export interface StaffPapersProps {
  schoolId: string
  staffId: string
  first: string
  name: string
  photoUrl?: string
  /** The person's gender, for "his" and "her". */
  context?: string
  /** "Driver, Bus 2" */
  job: string
  /** What the running-out paper matters for: "He drives Bus 2 every school day." */
  because?: string
  /** The reader is this person. */
  self: boolean
  teacher: boolean
  /** What their license is called: "Driver’s license". */
  license: string
  roles: readonly DocumentActorRole[]
  myUserId?: string
  nameOf: (userId: string) => string | undefined
  /** Asks for those names again, when they didn't come. */
  retryNames?: () => void
  back: DockBack
}

type Shown = { id: string; send: PaperSend } | { id: string; send?: undefined; paper: StaffPaper }

interface Adding {
  file: File
  likely?: PaperKind
  /** The file that failed the check, which a clean copy takes the place of. */
  insteadOf?: string
  /** The paper on file this one was asked to renew. */
  renews?: string
}

export function StaffPapers({ schoolId, staffId, first, name, photoUrl, context, job, because, self, teacher, license, roles, myUserId, nameOf, retryNames, back }: StaffPapersProps) {
  const { t, i18n } = useTranslation('people')
  const { t: common } = useTranslation('common')
  const date = useSchoolDate()
  const online = useOnlineStatus()
  const device = useDevice()
  const phone = device === 'phone'
  const touch = device !== 'desktop'
  const client = useQueryClient()
  const toast = useHigToast()
  const { ask, sheet } = useConfirm()
  const read = useSchoolDocuments(schoolId, { staffId })
  const remove = useRemoveSchoolDocument(schoolId, { staffId })
  const sends = usePaperSends(schoolId, staffId)
  const [readAt, setReadAt] = useState(() => Date.now())
  const [picked, setPicked] = useState<string>()
  const [reading, setReading] = useState<string>()
  const [closed, setClosed] = useState<string>()
  const [adding, setAdding] = useState<Adding>()
  const [waitingFiles, setWaitingFiles] = useState<File[]>([])
  const picker = useRef<HTMLInputElement>(null)
  const pickFor = useRef<Omit<Adding, 'file'>>({})
  const shelf = useRef<HTMLDivElement>(null)
  const look = useRef<HTMLElement>(null)

  const n = (v: number) => localDigits(v, i18n.language)
  const today = date.today
  const papers = read.data?.items
  const kinds = mayAdd(roles)
  const edit = kinds.length > 0
  // A paper already waits for the internet: another may wait with it, and its own line says why.
  const waiting = !online && sends.some((s) => s.step === 'waiting')
  const canAdd = online || waiting
  const nothing = papers?.every((p) => p.status === 'pending') && sends.length === 0

  useEffect(() => {
    if (papers) setReadAt(Date.now())
  }, [papers])
  const checking = papers?.some((p) => p.status === 'scanning')
  const { refetch } = read
  useEffect(() => {
    if (!papers || !online) return
    const timer = setInterval(refetch, checking ? CHECK_MS : LINK_MS)
    return () => clearInterval(timer)
  }, [papers, checking, online, refetch])

  // The address of a picture changes at every read; the one already shown stays while it still opens, so nothing loads twice.
  const pictures = useRef(new Map<string, { url: string; at: number }>())
  const pictureOf = (paper: StaffPaper) => {
    if (!paper.fileType.startsWith('image/') || !paper.downloadUrl) return undefined
    const held = pictures.current.get(paper.documentId)
    if (held && readAt - held.at < LINK_MS) return held.url
    pictures.current.set(paper.documentId, { url: paper.downloadUrl, at: readAt })
    return paper.downloadUrl
  }

  const choose = (to: Omit<Adding, 'file'> = {}) => {
    pickFor.current = to
    picker.current?.click()
  }
  const take = (files: readonly File[], to: Omit<Adding, 'file'> = {}) => {
    const good = files.filter((file) => {
      const why = refused(file, common)
      if (why) toast({ message: files.length > 1 ? `${file.name}: ${why}` : why })
      return !why
    })
    if (good.length === 0) return
    setAdding({ likely: urgentKind, ...to, file: good[0]! })
    setWaitingFiles(good.slice(1))
  }
  const closePanel = () => {
    setAdding(undefined)
    setWaitingFiles([])
  }

  const onTheWay = new Set(sends.flatMap((s) => s.replaces))
  const urgent = papers && paperToRenew(papers.filter((p) => !onTheWay.has(p.documentId)), today)
  const urgentKind = urgent && (kinds as readonly string[]).includes(urgent.documentType) ? (urgent.documentType as PaperKind) : undefined
  // Only the paper running out, or the one the person chose to renew, gives way. Any other paper is added beside what is on file.
  const renewing = (kind: PaperKind) => papers?.find((p) => p.documentId === (adding?.renews ?? urgent?.documentId) && p.documentType === kind)

  /** The paper on file a new one not through its check yet takes the place of. */
  const gives = (p: StaffPaper) => {
    const old = replacedBy(p.documentId)
    return papers?.find((other) => old.includes(other.documentId)) ?? (urgent?.documentType === p.documentType ? urgent : undefined)
  }

  // A renewed paper whose check ended while EdForge was closed still has its old one beside it.
  const told = useRef(false)
  useEffect(() => {
    if (!papers || !edit || !online) return
    void finishRenewals(schoolId, staffId, papers, client).then((all) => {
      if (!all && !told.current) toast({ message: t('staffPapers.stillThere') })
      told.current = !all
    })
  }, [papers, edit, online, schoolId, staffId, client, toast, t])

  const dropping = useDrop({ root: shelf, off: () => !edit || !online || !!adding || !!reading, onPut: (files, kind) => take(files, kind ? { likely: kind as PaperKind } : {}) })

  useDockPlace({
    shape: 'record',
    // The papers are a page of their own to the dock: the staff record's jobs (More, Ask for leave) are not theirs.
    kind: 'Staff papers',
    self,
    ...(edit && read.state === 'ready' && !(device === 'ipad' && nothing) && { jobs: { 'Add a paper': { onPress: () => choose(), label: t('staffPapers.addPaper'), icon: Upload, phoneGlyph: true, enabled: canAdd, style: device === 'ipad' ? 'create' : 'filled' } } }),
    back,
  })

  const add = ({ kind, number, expiresOn }: PaperDraft) => {
    if (!adding) return
    const old = renewing(kind)
    sendPaper(
      {
        schoolId,
        staffId,
        file: adding.file,
        details: { documentType: kind, ...(old?.documentTitle && { documentTitle: old.documentTitle }), ...(number && { issuerDocumentIdentificationCode: number }), ...(expiresOn && { expiresOn }) },
        replaces: [adding.insteadOf, old?.documentId].filter((id): id is string => !!id),
      },
      client,
    )
    setPicked(undefined)
    setClosed(undefined)
    const [next, ...rest] = waitingFiles
    setAdding(next && { file: next })
    setWaitingFiles(rest)
  }

  const title = <span>{t('staffProfile.pages.papers')}</span>
  const who = (
    <span className="inline-flex items-center gap-2 align-middle" data-clarity-mask="true">
      <Avatar name={name} photoUrl={photoUrl} decorative className="size-6 text-2xs" />
      <span>{[name, job].filter(Boolean).join(' · ')}</span>
    </span>
  )
  const addButton = (
    <button type="button" className={cn(recordButton.filled, nothing ? 'mt-6' : 'translate-y-0.5', 'touch:min-h-11 touch:text-base touch:leading-[1.4] disabled:opacity-45')} disabled={!canAdd} aria-describedby={canAdd ? undefined : 'papers-offline'} onClick={() => choose()}>
      <Upload aria-hidden="true" />
      {t('staffPapers.addPaper')}
    </button>
  )
  const frame = (body: ReactNode, actions?: ReactNode) => (
    <>
      <PageHead title={title} sub={touch ? undefined : who} actions={touch || adding ? undefined : actions} className="[&>div]:items-end" />
      <PageSchoolLine className={device === 'ipad' ? '[&>button]:-mt-5' : 'phone:[&>button]:-mt-2.25'} />
      {touch && <p className={cn('text-text-secondary', phone ? 'mb-4.25 mt-1.25 text-phone-subhead leading-5.5' : 'mb-5.5 mt-1 text-sm leading-5')}>{who}</p>}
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
          take(files, pickFor.current)
        }}
      />
      {adding && (
        <AddPaper
          key={`${adding.insteadOf ?? ''}${adding.likely ?? ''}${waitingFiles.length}`}
          first={first}
          context={context}
          file={adding.file}
          kinds={kinds}
          likely={adding.likely}
          renewing={renewing}
          onChangeFile={() => choose({ likely: adding.likely, insteadOf: adding.insteadOf, renews: adding.renews })}
          onClose={closePanel}
          onAdd={add}
        />
      )}
      {sheet}
    </>
  )

  if (read.state === 'loading') return frame(<PapersLoading phone={phone} label={t('staffPapers.loading', { first })} />)
  if (read.state === 'refused') return <NoAccess page={t('staffProfile.pages.papers')} />
  if (read.state === 'off') {
    return frame(
      <div role="status" className="max-w-140 rounded-2xl bg-background-secondary px-6 py-7 text-phone-subhead leading-5.5 text-text-secondary">
        <b className="mb-1 block font-semibold text-text-primary">{t('staffPapers.off.title')}</b>
        {t(self ? 'staffPapers.off.mine' : 'staffPapers.off.text')}
      </div>,
    )
  }
  if (!papers) return frame(<ErrorState title={t('staffPapers.error', { first })} onRetry={refetch} />)

  const tall = phone ? Math.round(across(2, 28) / ratioOf('form')) : device === 'ipad' ? 140 : 160
  const phoneWide = phone ? across(2, 20) : undefined

  if (nothing) {
    const usual = (['appointment_letter', 'staff_id_copy', 'licence'] as const).filter((kind) => self || (kinds as readonly string[]).includes(kind))
    return frame(
      <div ref={shelf} className={cn('ef-papers pl-1.25', device === 'ipad' ? 'mt-8' : 'mt-4')}>
        <Empty
          title={self ? t('staffPapers.empty.mine') : t('staffPapers.empty.title', { first })}
          text={`${t(self ? 'staffPapers.empty.usualMine' : usual.length === 3 ? 'staffPapers.empty.usual' : 'staffPapers.empty.usualTwo', { context, first, license: lower(license) })} ${t('staffPapers.empty.reminder')}`}
          places={usual.map((kind, i) => (
            <Tile key={kind} doc={kind} kind={drawnAs(kind)} {...tileSize(usual, i, tall, phoneWide)} face={{ is: 'blank' }} name={kind === 'licence' ? license : t(`staffProfile.paperKinds.${kind}`)} still={!edit || !online} aim={dropping.aimed === kind} onAdd={() => choose({ likely: kind })} />
          ))}
          action={edit && !phone ? addButton : undefined}
        />
        {!online && edit && <p id="papers-offline" className="mt-3 text-phone-footnote leading-4.5 text-text-secondary">{t('staffPapers.addOffline')}</p>}
      </div>,
    )
  }

  // ── The shelf ────────────────────────────────────────────────────────────
  const shown: Shown[] = [
    ...sends.map((send) => ({ id: `send-${send.id}`, send })),
    ...onShelf(papers, today).filter((p) => !sends.some((s) => s.documentId === p.documentId)).map((paper) => ({ id: paper.documentId, paper })),
  ]
  const typeOf = (x: Shown) => (x.send ? x.send.details.documentType : x.paper.documentType)
  const kindName = (type: string, own?: string) => own ?? t(`staffProfile.paperKinds.${type === 'staff_other' ? 'other' : type}`, { defaultValue: t('staffProfile.paperKinds.other') })
  const paperName = (p: StaffPaper) => kindName(p.documentType, p.documentTitle)
  const nameOfShown = (x: Shown) => {
    const plain = x.send ? kindName(x.send.details.documentType, x.send.details.documentTitle) : paperName(x.paper)
    const renewal = x.send ? x.send.replaces.length > 0 : x.paper.status !== 'ready' && !!gives(x.paper)
    return renewal ? t('staffPapers.renewedName', { paper: plain }) : plain
  }
  const say = (s: PaperSend) =>
    sending(s.step, { pct: s.pct, who: t('staffPapers.whose', { first }), at: device === 'desktop' ? 'computer' : device, pages: s.picture ? [{ small: s.picture }] : undefined }, common)
  const slow = (p: StaffPaper) => Date.now() - Date.parse(p.uploadedAt) > MINUTE
  /** A file someone else sent, still with the safety check. */
  const sayChecking = (p: StaffPaper) => sending(slow(p) ? 'slow' : 'checking', { who: t('staffPapers.whose', { first }) }, common)
  const faceOf = (x: Shown): Face => {
    if (x.send) return say(x.send).face
    if (x.paper.status === 'quarantined') return { is: 'private' }
    if (x.paper.status === 'scanning') return sayChecking(x.paper).face
    const picture = pictureOf(x.paper)
    return { is: 'ready', pages: picture ? [{ small: picture }] : [] }
  }
  const medium = (day: string) => date.format(day, 'medium')
  const ends = (p: StaffPaper) => {
    const left = daysLeft(p, today)
    if (left === undefined) return undefined
    if (left < 0) return { text: t('staffPapers.ranOut', { count: -left, n: n(-left) }), tone: 'danger' as const }
    if (left > WARN_DAYS) return { text: t('staffPapers.runsOutOn', { date: medium(p.expiresOn!) }) }
    return { text: left === 0 ? t('staffPapers.runsOutToday') : t('staffPapers.runsOutIn', { count: left, n: n(left) }), tone: 'warning' as const }
  }
  const added = (p: StaffPaper) => (p.uploadedBy === myUserId && Date.now() - Date.parse(p.uploadedAt) < 5 * MINUTE ? t('staffPapers.justNow') : medium(schoolDayOf(p.uploadedAt) ?? p.uploadedAt))
  const statusOf = (x: Shown) => {
    if (x.send) return say(x.send).status
    if (x.paper.status === 'quarantined') return { text: t('staffPapers.apart.status'), tone: 'danger' as const }
    return x.paper.status === 'scanning' ? sayChecking(x.paper).status : ends(x.paper)
  }

  const sel = shown.find((x) => x.id === picked) ?? shown[0]!

  // ── The sentence over it ─────────────────────────────────────────────────
  const renewalWords = (x: Shown) => (typeOf(x) === 'licence' ? t('staffPapers.theLicense') : t('staffPapers.theCopy'))
  const lead = () => {
    const top = shown[0]!
    if (top.send) return top.send.replaces.length > 0 ? t(`staffPapers.way.${top.send.step}`, { paper: renewalWords(top) }) : say(top.send).lead
    if (top.paper.status === 'quarantined' && edit) return t('staffPapers.apart.lead', { paper: gives(top.paper) ? renewalWords(top) : t('staffPapers.newPaper') })
    if (top.paper.status === 'scanning') return t(`staffPapers.way.${slow(top.paper) ? 'slow' : 'checking'}`, { paper: gives(top.paper) ? renewalWords(top) : t('staffPapers.newPaper') })
    if (!urgent) return undefined
    const left = daysLeft(urgent, today)!
    const words = { first, paper: lower(paperName(urgent)), date: date.format(urgent.expiresOn!.slice(0, 10), 'monthDay'), when: left === 0 ? t('staffPapers.when.today') : t('staffPapers.when.in', { count: left, n: n(left) }), count: Math.abs(left), n: n(Math.abs(left)) }
    const key = left < 0 ? 'Out' : ''
    if (self && !edit) return `${t(`staffPapers.lead.mine${key}`, words)} ${t(teacher ? 'staffPapers.lead.renewSelf' : 'staffPapers.lead.bring')}`
    return [t(`staffPapers.lead.theirs${key}`, words), because].filter(Boolean).join(' ')
  }
  const leadWords = lead()

  // ── One paper, opened ────────────────────────────────────────────────────
  const drop = async (p: StaffPaper) => {
    const ok = await ask({ title: t('staffPapers.delete.title', { paper: lower(paperName(p)) }), body: t('staffPapers.delete.body', { first }), confirmLabel: t('staffPapers.delete.yes'), cancelLabel: t('staffPapers.delete.keep'), tone: 'danger' })
    if (!ok) return
    try {
      await remove.mutateAsync(p.documentId)
      setPicked(undefined)
      toast({ message: t('staffPapers.delete.done', { paper: paperName(p) }) })
    } catch {
      toast({ message: t('staffPapers.delete.failed') })
    }
  }
  const factsOf = (p: StaffPaper) => {
    const by = nameOf(p.uploadedBy)
    const left = daysLeft(p, today)
    const facts: [string, ReactNode][] = []
    if (p.issuerDocumentIdentificationCode) facts.push([t('staffPapers.facts.number'), <span key="no" data-clarity-mask="true">{p.issuerDocumentIdentificationCode}</span>])
    if (p.expiresOn && left !== undefined) facts.push([t('staffPapers.facts.runsOut'), [medium(p.expiresOn), left < 0 ? t('staffPapers.ranOut', { count: -left, n: n(-left) }) : left === 0 ? t('staffPapers.when.today') : t('staffPapers.when.in', { count: left, n: n(left) })].join(' · ')])
    facts.push([t('staffPapers.facts.added'), [medium(schoolDayOf(p.uploadedAt) ?? p.uploadedAt), by].filter(Boolean).join(' · ')])
    return facts
  }
  const openPaper = (x: Shown) => {
    if (x.send || x.paper.status !== 'ready') return
    // There is no picture of a PDF's pages to show here, so the file itself opens.
    if (!phone && !pictureOf(x.paper) && x.paper.downloadUrl) window.open(x.paper.downloadUrl, '_blank', 'noopener')
    else setReading(x.id)
  }
  const about = (x: Shown) => {
    if (x.send) {
      const s = x.send
      return <SendBox say={say(s)} moving={s.step === 'checking'} onAct={(act) => (act === 'again' ? sendAgain(s.id, client) : stopSending(s.id))} />
    }
    const p = x.paper
    const mine = mayChange(p.documentType, roles)
    if (p.status === 'scanning') return <SendBox say={sayChecking(p)} moving={!slow(p)} onAct={() => undefined} />
    if (p.status === 'quarantined') {
      const old = gives(p)
      const acts: LookAct[] = mine && online ? [{ label: t('staffPapers.apart.again'), icon: 'upload', onPress: () => choose({ likely: p.documentType as PaperKind, insteadOf: p.documentId, renews: old?.documentId }) }, { label: t('staffPapers.apart.delete'), icon: 'delete', onPress: () => void drop(p) }] : []
      return <KeptApart stays={old ? t('staffPapers.apart.stays', { paper: p.documentType === 'licence' ? t('staffPapers.license') : t('staffPapers.copy'), date: date.format(old.expiresOn!.slice(0, 10), 'monthDay') }) : undefined} acts={acts} />
    }
    const acts: LookAct[] = mine ? [...(p.expiresOn ? [{ label: p.documentType === 'licence' ? t('staffPapers.renew') : t('staffPapers.renewCopy'), icon: 'upload' as const, onPress: () => choose({ likely: p.documentType as PaperKind, renews: p.documentId }) }] : []), { label: t('staffPapers.delete.act'), icon: 'delete', off: !online, onPress: () => void drop(p) }] : []
    return <OnFile facts={factsOf(p)} href={p.downloadUrl} onOpen={() => openPaper(x)} acts={acts} />
  }

  const openOne = shown.find((x) => x.id === reading)
  // On a phone a file that needs someone stands over the page until it is closed.
  const needs = phone && shown[0]!.id !== closed && !adding ? shown[0] : undefined
  const asSheet = needs && (needs.send ? ['waiting', 'failed'].includes(needs.send.step) : needs.paper.status === 'quarantined' && edit) ? needs : undefined
  const sheetFor = asSheet ?? (phone && picked ? shown.find((x) => x.id === picked && (x.send || x.paper.status !== 'ready')) : undefined)

  const selKind = drawnAs(typeOf(sel))
  const main = (
    <div className="min-w-0">
      {leadWords && <p className={LEAD}>{leadWords}</p>}
      {!online && !waiting ? (
        <>
          <OfflineLine offline savesHere={false} asOf={formatSchoolTime(new Date(readAt), { language: i18n.language })} className="mb-4.5" />
          {edit && <p id="papers-offline" className="-mt-0.5 mb-3 text-phone-footnote leading-4.5 text-text-secondary">{t('staffPapers.addOffline')}</p>}
        </>
      ) : self && !edit ? (
        <p className="ef-fresh mb-4.5">{t('staffPapers.askOffice')}</p>
      ) : (
        // Says "offline" itself, so the frame keeps its own banner back.
        <div data-page-offline={waiting || undefined}>
          <FreshLine asOf={readAt} className="mb-4.5" />
        </div>
      )}
      {read.stale && online && <ErrorState size="inline" className="mb-4.5" title={t('staffPapers.stale')} onRetry={refetch} />}
      {retryNames && online && <ErrorState size="inline" className="mb-4.5" title={t('staffPapers.namesFailed')} onRetry={retryNames} />}
      <div ref={shelf} className="ef-papers mt-4 pl-1.25">
        <Shelf label={t('staffProfile.pages.papers')}>
          {dropping.dropping && dropping.aimed !== null && <DropSpot count={dropping.count} aimed={dropping.aimed === 'spot'} h={tall} />}
          {shown.map((x, i) => (
            <Tile
              key={x.id}
              doc={x.id}
              kind={drawnAs(typeOf(x))}
              {...tileSize(shown.map(typeOf), i, tall, phoneWide)}
              face={faceOf(x)}
              run={x.send?.step === 'checking' || (!x.send && x.paper.status === 'scanning')}
              name={nameOfShown(x)}
              line={x.send || x.paper.status === 'scanning' ? undefined : added(x.paper)}
              status={statusOf(x)}
              current={!phone && x === sel}
              onOpen={() => {
                if (!phone && x !== sel) return setPicked(x.id)
                if (x.send || x.paper.status !== 'ready') return setPicked(x.id)
                openPaper(x)
              }}
            />
          ))}
        </Shelf>
      </div>
      {!(self && !edit) && <p className="mx-4 mb-0 mt-6 text-xs leading-4 text-text-tertiary">{t('staffPapers.note', { first })}</p>}
    </div>
  )

  return frame(
    <>
      {phone ? (
        main
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_350px] items-start gap-6 touch:grid-cols-[minmax(0,1fr)_320px] touch:gap-5">
          {main}
          <aside ref={look} aria-label={nameOfShown(sel)} className="sticky top-6 rounded-2xl bg-background-secondary p-5 shadow-raised dark:border dark:border-solid dark:border-separator dark:p-4.75 dark:shadow-none">
            <div className="mb-4.5 flex justify-center">
              <Preview kind={selKind} face={faceOf(sel)} run={sel.send?.step === 'checking'} size={ratioOf(selKind) > 1 ? { w: device === 'ipad' ? 278 : 306 } : { h: device === 'ipad' ? 230 : 260 }} />
            </div>
            <h2 className="m-0 font-[family-name:var(--font-display)] text-lg font-semibold leading-6.5">{nameOfShown(sel)}</h2>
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
          {about(sheetFor)}
        </PaperSheet>
      )}
      {openOne && !openOne.send && (
        <Reader
          docs={[{ kind: drawnAs(typeOf(openOne)), face: faceOf(openOne), title: nameOfShown(openOne), meta: name, side: <><h2>{nameOfShown(openOne)}</h2><Facts facts={factsOf(openOne.paper)} /></> }]}
          from={() => (phone ? shelf.current?.querySelector<HTMLElement>(`[data-doc="${openOne.id}"]`) : look.current) ?? null}
          onClose={() => setReading(undefined)}
          onDownload={openOne.paper.downloadUrl ? () => window.open(openOne.paper.downloadUrl, '_blank', 'noopener') : undefined}
        />
      )}
    </>,
    edit ? addButton : undefined,
  )
}

function PaperSheet(props: { title: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  useNoDock(true)
  return <Sheet open {...props} />
}

/** The page's own shape while the papers are read. */
function PapersLoading({ phone, label }: { phone: boolean; label: string }) {
  const tiles = (
    <div className="ed-shelf">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5">
          <Skeleton className="h-40 w-31 rounded-[6px]" />
          <Skeleton className="h-3.5 w-26 rounded-[6px]" />
          <Skeleton className="h-3 w-21 rounded-[6px]" />
        </div>
      ))}
    </div>
  )
  return (
    <LoadingState label={label} size="inline" delayMs={0}>
      <Skeleton className="mb-5.5 h-6.5 w-[44%] rounded-[6px] phone:mb-4.5 phone:h-5.5 phone:w-[70%]" />
      {phone ? (
        Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="mb-2 h-14 w-full rounded-2xl" />)
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_350px] gap-6 touch:grid-cols-[minmax(0,1fr)_320px] touch:gap-5">
          {tiles}
          <Skeleton className="h-90 w-full rounded-2xl" />
        </div>
      )}
    </LoadingState>
  )
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
