/**
 * Print ID cards (/print?section=; design print/id-cards): one classroom's student cards as the
 * server prints them. The school's admin, principal and vice principal print; the server refuses
 * anyone else. Staff cards are not built here.
 */
import { useContext, useEffect, useId, useState } from 'react'
import { Navigate, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ID_CARDS_MAX } from '@aibrains/shared-types'
import { ABACContext, isListedSchool } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
import { featureSwitchesQuery } from '@edforge/api-client/features'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, schoolToday } from '@edforge/date-utils'
import { getSchoolContext, navigateApp } from '@edforge/config/school-context-channel'
import {
  Avatar,
  Button,
  DateInput,
  EmptyState,
  ErrorState,
  Input,
  OfflineLine,
  PaperCalm,
  PaperChoice,
  PaperHow,
  PaperLayout,
  PaperLead,
  PaperList,
  PaperListRow,
  PaperMain,
  PaperPrint,
  PaperSide,
  PageSchoolLine,
  Skeleton,
  SkeletonRows,
  useOnlineStatus,
  usePaperDevice,
  type PaperDevice,
} from '@edforge/ui'
import { ChevronLeft, FlipHorizontal2, Lock, Printer } from 'lucide-react'
import { useAcademicsI18n } from '../../../lib/i18n'
import { publishTrail, classroomTitle } from '../../../lib/classroom-title'
import { saveFile } from '../../../lib/download'
import { showErrorToast } from '../../../lib/requestIdToast'
import { studentIdCardsPdf, type IdCardPrintRequest } from '../../../services/id-card.service'
import { useActiveSchoolId } from '../../../stores/app.store'
import { ChooseStudents } from './ChooseStudents'
import { IdCardPdfPreviewSlot } from './IdCardPdfPreviewSlot'
import { useIdCards } from './useIdCards'
import { useMayPrintIdCards } from './useMayPrintIdCards'

const PER_SHEET = 9

export function IdCardsPage() {
  const sectionId = (useSearch({ strict: false }) as { section?: string }).section
  const schoolId = useActiveSchoolId() || ''
  if (!sectionId) return <Navigate to="/classrooms" replace />
  // A new classroom or school starts its choices again.
  return <ClassroomCards key={`${schoolId}:${sectionId}`} sectionId={sectionId} schoolId={schoolId} />
}

function Head({ device, sub }: { device: PaperDevice; sub?: string }) {
  const { t } = useAcademicsI18n()
  if (device === 'phone') {
    return (
      <>
        <h1 className="ef-display mt-1 mb-4 text-3xl leading-9">{t('idCards.title')}</h1>
        <PageSchoolLine />
        {sub && <p className="-mt-0.5 mb-4 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
      </>
    )
  }
  return (
    <div className="pt-2 pb-5">
      <h1 className={device === 'ipad' ? 'ef-display m-0 text-2xl leading-7.5' : 'ef-display m-0 text-3xl leading-9'}>{t('idCards.title')}</h1>
      {device === 'ipad' && <PageSchoolLine />}
      {sub && <p className="mt-1 mb-0 text-sm leading-5 text-text-secondary">{sub}</p>}
    </div>
  )
}

function ClassroomCards({ sectionId, schoolId }: { sectionId: string; schoolId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const device = usePaperDevice()
  const online = useOnlineStatus()
  const user = useContext(ABACContext)?.user
  const { on, allowed } = useMayPrintIdCards(schoolId)
  // The flag waits for the server's switch; a switch still loading, or unread, is not "off".
  const switches = useQuery({ ...featureSwitchesQuery(), enabled: !on && isListedSchool(user?.tenantId) })
  const [refused, setRefused] = useState<'off' | 'denied' | null>(null)
  const cards = useIdCards(sectionId, schoolId, on && allowed)

  const [who, setWho] = useState<'all' | 'chosen'>('all')
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [choosing, setChoosing] = useState(false)
  const [layout, setLayout] = useState<'sheet' | 'single'>('sheet')
  const [day, setDay] = useState<string | null>(null)
  const dayId = useId()

  const title = cards.section ? classroomTitle(cards.section) : ''
  useEffect(() => {
    if (!title) return
    return publishTrail('/print', [
      { label: t('idCards.classes'), path: '/academics/classrooms' },
      { label: title, path: `/academics/classrooms/${sectionId}` },
      { label: t('idCards.title') },
    ])
  }, [title, sectionId, t])
  useDockPlace({ shape: 'record', kind: 'Section (class)', back: { label: title || t('idCards.classes') }, more: [] })
  useFramePage()

  const print = useMutation({
    mutationFn: async (request: IdCardPrintRequest) => saveFile(await studentIdCardsPdf(request), 'id-cards.pdf'),
    onSuccess: () => setChoosing(false),
    onError: (err) => {
      const { code } = readApiError(err)
      if (code === 'ID_CARDS_DISABLED') return setRefused('off')
      if (code === 'ID_CARDS_FORBIDDEN') return setRefused('denied')
      if (code === 'STUDENT_NOT_IN_SECTION') cards.retry()
      showErrorToast(t('studentsList.cards.failed'), err)
    },
  })

  const enrolled = on && allowed && !cards.loading && !cards.failed ? cards.students.length : cards.section?.currentEnrollment
  const sub = cards.section && enrolled != null ? t('idCards.sub', { name: title, count: enrolled, n: formatNumber(enrolled) }) : undefined
  const calm = (kind: 'off' | 'empty') => (
    <div>
      <Head device={device} sub={sub} />
      <PaperCalm title={t(`idCards.${kind}.title`)}>{t(`idCards.${kind}.body`)}</PaperCalm>
    </div>
  )
  if (!allowed || refused === 'denied') {
    return (
      <div>
        <Head device={device} sub={sub} />
        {/* The kit's no-access card with its way back as the drawing has it, a button. */}
        <EmptyState
          icon={<Lock />}
          title={t('idCards.denied.title')}
          description={t('idCards.denied.body')}
          action={
            <button type="button" className="ef-btn plain" onClick={() => navigateApp('/home')}>
              <ChevronLeft aria-hidden="true" />
              {t('common:states.noAccess.back', { defaultValue: 'Back to Today' })}
            </button>
          }
        />
      </div>
    )
  }
  const switchUnknown = !on && isListedSchool(user?.tenantId) && !switches.isSuccess
  if (refused === 'off' || (!on && !switchUnknown)) return calm('off')
  if ((!on && switches.isError) || cards.failed) {
    return (
      <div>
        <Head device={device} sub={sub} />
        <ErrorState
          title={t('idCards.error.title')}
          description={t('idCards.error.body')}
          onRetry={() => (on ? cards.retry() : void switches.refetch())}
        />
      </div>
    )
  }
  if (!on || cards.loading) {
    return (
      <>
        <Head device={device} />
        <div aria-busy="true">
          <Skeleton className="mt-1.5 mb-4.5 h-6.5 w-[46%]" />
          {device !== 'phone' && <SkeletonRows rows={9} />}
        </div>
      </>
    )
  }
  if (cards.students.length === 0) return calm('empty')

  // While the panel is open the page already says what the ticks add up to.
  const some = who === 'chosen' || (choosing && chosen.size > 0)
  const selected = some ? cards.students.filter((s) => chosen.has(s.id)) : cards.students
  const count = selected.length
  const sheets = Math.ceil(count / PER_SHEET)
  const missing = cards.withoutPhoto ? selected.filter((s) => cards.withoutPhoto!.has(s.id)) : null
  const request: IdCardPrintRequest = {
    schoolId,
    sectionId,
    ...(some && { studentIds: selected.map((s) => s.id) }),
    layout,
    ...(day && { validUntil: day }),
  }
  const calendar = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  const today = schoolToday(getSchoolContext().resolvedSettings?.timezone)

  const cardsText = t('idCards.cards', { count, n: formatNumber(count) })
  const sheetsText = t('idCards.sheets', { count: sheets, n: formatNumber(sheets) })
  const lead = [
    some
      ? t('idCards.lead.chosen', { students: t('idCards.studentsCount', { count, n: formatNumber(count) }), cards: cardsText, sheets: sheetsText })
      : layout === 'single'
        ? t('idCards.lead.single', { cards: cardsText })
        : t('idCards.lead.sheet', { cards: cardsText, sheets: sheetsText }),
    missing?.length ? t(some ? 'idCards.lead.missingChosen' : 'idCards.lead.missing', { count: missing.length, n: formatNumber(missing.length) }) : '',
  ]
    .filter(Boolean)
    .join(' ')

  const tooMany = count > ID_CARDS_MAX ? t('studentsList.cards.tooMany', { max: formatNumber(ID_CARDS_MAX) }) : undefined
  const noDay = day === '' ? t('idCards.valid.choose') : day && day < today ? t('idCards.valid.past') : undefined
  const unavailable = !online ? t('idCards.offline') : (tooMany ?? noDay)
  const send = () => {
    if (!print.isPending) print.mutate(request)
  }

  const fresh = <OfflineLine savesHere={false} asOf={formatSchoolTime(new Date(cards.updatedAt))} offline={!online} />
  const side = (
    <PaperSide device={device} lead={<PaperLead>{lead}</PaperLead>} fresh={fresh}>
      <PaperChoice
        device={device}
        label={t('idCards.who.label')}
        value={some ? 'chosen' : 'all'}
        onChange={(v) => {
          if (v === 'chosen') setChoosing(true)
          else setWho('all')
        }}
        options={[
          { value: 'all', label: t('idCards.who.all', { count: cards.students.length, n: formatNumber(cards.students.length) }) },
          { value: 'chosen', label: some ? t('idCards.who.chosen', { n: formatNumber(count) }) : t('idCards.who.choose') },
        ]}
      />
      <PaperChoice
        device={device}
        label={t('idCards.paper.label')}
        value={layout}
        onChange={setLayout}
        options={[
          { value: 'sheet', label: t('idCards.paper.sheet') },
          { value: 'single', label: t('idCards.paper.single') },
        ]}
      />
      <PaperChoice
        device={device}
        label={t('idCards.valid.label')}
        value={day === null ? 'year' : 'other'}
        onChange={(v) => setDay(v === 'year' ? null : (day ?? cards.validUntil ?? ''))}
        options={[
          { value: 'year', label: cards.validUntil ? t('idCards.valid.year', { date: formatSchoolDate(cards.validUntil, 'medium', { calendar }) }) : t('idCards.valid.yearUnknown') },
          { value: 'other', label: t('idCards.valid.other') },
        ]}
      />
      {day !== null && (
        <div className="-mt-2 mb-4 max-w-60">
          <label htmlFor={dayId} className="sr-only">
            {t('idCards.valid.label')}
          </label>
          {calendar === 'bikram_sambat' ? (
            <DateInput id={dayId} value={day} onChange={setDay} calendarSystem={calendar} today={today} />
          ) : (
            <Input id={dayId} type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
          )}
        </div>
      )}
      <PaperPrint
        device={device}
        label={layout === 'single' ? t('idCards.print.single', { cards: cardsText }) : t('idCards.print.sheet', { cards: cardsText, sheets: sheetsText })}
        icon={<Printer aria-hidden="true" />}
        quiet={choosing || print.isPending}
        unavailable={unavailable}
        note={t('idCards.print.note')}
        onPrint={send}
      />
      {cards.photosFailed ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm leading-5 text-text-secondary">
          {t('idCards.photos.failed')}
          <Button variant="tonal" size="sm" onClick={cards.retryPhotos}>
            {t('common:actions.retry')}
          </Button>
        </div>
      ) : missing?.length ? (
        <PaperList title={t('idCards.photos.title')}>
          {missing.map((s) => (
            <PaperListRow
              key={s.id}
              lead={<Avatar personKind="student" personId={s.id} name={s.name} size="sm" decorative />}
              title={<span data-clarity-mask="true">{s.name}</span>}
              sub={<span data-clarity-mask="true">{t('idCards.photos.row', { id: s.number })}</span>}
            />
          ))}
        </PaperList>
      ) : null}
    </PaperSide>
  )

  const main = (
    <PaperMain>
      <IdCardPdfPreviewSlot request={request} />
      {device !== 'phone' && <PaperHow icon={<FlipHorizontal2 aria-hidden="true" strokeWidth={1.75} />}>{t(layout === 'single' ? 'idCards.how.single' : 'idCards.how.sheet')}</PaperHow>}
    </PaperMain>
  )

  const chosenCount = chosen.size
  return (
    <div>
      <Head device={device} sub={sub} />
      {device === 'phone' ? (
        <>
          <PaperLead>{lead}</PaperLead>
          <div className="my-3">{fresh}</div>
          {main}
          {side}
        </>
      ) : (
        <PaperLayout device={device} main={main} side={side} />
      )}
      <ChooseStudents
        open={choosing}
        onClose={() => {
          setChoosing(false)
          setWho(chosen.size ? 'chosen' : 'all')
        }}
        students={cards.students}
        chosen={chosen}
        onChange={setChosen}
        cardsText={t('idCards.cards', { count: chosenCount, n: formatNumber(chosenCount) })}
        summary={t('idCards.choose.summary', {
          cards: t('idCards.cards', { count: chosenCount, n: formatNumber(chosenCount) }),
          sheets: t('idCards.sheets', { count: Math.ceil(chosenCount / PER_SHEET), n: formatNumber(Math.ceil(chosenCount / PER_SHEET)) }),
        })}
        blocked={!online ? t('idCards.offline') : chosenCount > ID_CARDS_MAX ? t('studentsList.cards.tooMany', { max: formatNumber(ID_CARDS_MAX) }) : undefined}
        busy={print.isPending}
        onPrint={() => {
          setWho('chosen')
          print.mutate({ ...request, studentIds: cards.students.filter((s) => chosen.has(s.id)).map((s) => s.id) })
        }}
      />
    </div>
  )
}
