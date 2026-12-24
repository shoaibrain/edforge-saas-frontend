/**
 * Paper golden page (S1-parts): Print ID cards as the approved view `final-papers-id-cards` draws it
 * for Grade 9 A of the sample school, built only from the Paper kit and the shared parts.
 * `?state=` picks the design's state: default, backs, offline, loading, error, off, denied.
 *
 * Not drawn here because the design has no screen for them yet, named so the gaps stay visible:
 * the Choose students panel (state choose, sheet kit), the one-card-per-page layout, the Another day
 * picker and the staff cards (state staff, the same layout on People data).
 */
import { useState } from 'react'
import { useDockPlace, useFramePage, type DockPlace } from '@edforge/config/dock-place'
import { Camera, FlipHorizontal2, Printer } from 'lucide-react'
import {
  Avatar,
  ErrorState,
  IdCard,
  OfflineLine,
  PaperBar,
  PaperCalm,
  PaperChoice,
  PaperFix,
  PaperHow,
  PaperLayout,
  PaperLead,
  PaperList,
  PaperListRow,
  PaperMain,
  PaperMore,
  PaperPieces,
  PaperPrint,
  PaperSheet,
  PaperSide,
  PaperSides,
  SheetPager,
  Skeleton,
  SkeletonRows,
  mirrorRows,
  usePaperDevice,
  type PaperDevice,
} from '@edforge/ui'
import { ALDER, GRADE_9A, VALID_UNTIL, type GoldenHolder } from './grade-9a'

const STATES = ['default', 'backs', 'offline', 'loading', 'error', 'off', 'denied'] as const
type State = (typeof STATES)[number]
type Side = 'front' | 'back'

function stateFromUrl(): State {
  const s = new URLSearchParams(window.location.search).get('state') as State | null
  return s && STATES.includes(s) ? s : 'default'
}

const PER_SHEET = 9
const SHEETS = Math.ceil(GRADE_9A.length / PER_SHEET)
const MISSING = GRADE_9A.filter((h) => !h.photo)

function Card({ holder, side, width }: { holder: GoldenHolder; side: Side; width?: number }) {
  return (
    <IdCard
      brand={ALDER}
      kind="student"
      lang="en"
      template="tall"
      side={side}
      width={width}
      name={holder.name}
      photoInitials={holder.photo}
      fields={[
        { label: 'Student ID', value: holder.studentId },
        { label: 'Class', value: '9 A' },
      ]}
      back={[
        { label: 'Parent', value: `Parent of ${holder.name.split(' ')[0]}` },
        { label: 'Phone', value: `(970) •••-01${holder.studentId.slice(-2)}` },
      ]}
      validity={VALID_UNTIL}
    />
  )
}

function first(h: GoldenHolder | undefined): string {
  return h?.name.split(' ')[0] ?? ''
}

function Side({ device, state }: { device: PaperDevice; state: State }) {
  const offline = state === 'offline'
  const fresh = <OfflineLine asOf={offline ? '10:31 AM' : '10:48 AM'} offline={offline} />
  return (
    <PaperSide device={device} lead={<PaperLead>{LEAD}</PaperLead>} fresh={fresh}>
      <PaperChoice
        device={device}
        label="Who"
        value="all"
        options={[
          { value: 'all', label: 'All 18 students' },
          { value: 'choose', label: 'Choose students' },
        ]}
      />
      <PaperChoice
        device={device}
        label="Paper"
        value="sheet"
        options={[
          { value: 'sheet', label: '9 to a letter sheet' },
          { value: 'single', label: 'One card per page' },
        ]}
      />
      <PaperChoice
        device={device}
        label="Valid until"
        value="year"
        options={[
          { value: 'year', label: 'Jun 11, 2027 · end of the year' },
          { value: 'other', label: 'Another day' },
        ]}
      />
      <PaperPrint
        device={device}
        label={`Print ${GRADE_9A.length} cards · ${SHEETS} sheets`}
        icon={<Printer aria-hidden="true" />}
        unavailable={offline ? 'Making the cards needs the internet.' : undefined}
        note="Opens a PDF to print or save."
      />
      <PaperList
        title="No photo yet"
        fix={
          <PaperFix href="#" icon={<Camera aria-hidden="true" strokeWidth={1.75} />}>
            Take their photos
          </PaperFix>
        }
      >
        {MISSING.map((h) => (
          <PaperListRow
            key={h.studentId}
            lead={<Avatar name={h.name} decorative className="h-6 w-6 text-2xs" />}
            title={h.name}
            sub={`ID ${h.studentId} · prints an empty photo box`}
          />
        ))}
      </PaperList>
    </PaperSide>
  )
}

const SUB = `Grade 9 A · ${GRADE_9A.length} students`
// Pushed from the class: Back to it and no job, so phone and iPad show Back and Search (2.0.2). An empty More draws no More circle.
const PLACE: DockPlace = { shape: 'record', kind: 'Section (class)', back: { label: 'Grade 9 A' }, more: [] }

function Head({ device }: { device: PaperDevice }) {
  if (device === 'phone') {
    return (
      <>
        <h1 className="ef-display mt-1 mb-4 text-3xl leading-9">ID cards</h1>
        <p className="-mt-0.5 mb-4 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{SUB}</p>
      </>
    )
  }
  return (
    <div className="pt-2 pb-5">
      <h1 className={device === 'ipad' ? 'ef-display m-0 text-2xl leading-7.5' : 'ef-display m-0 text-3xl leading-9'}>ID cards</h1>
      <p className="mt-1 mb-0 text-sm leading-5 text-[rgb(var(--text-secondary))]">{SUB}</p>
    </div>
  )
}

const LEAD = `${GRADE_9A.length} cards on ${SHEETS} sheets. ${MISSING.length} students have no photo yet.`

function Loading({ device }: { device: PaperDevice }) {
  const phone = device === 'phone'
  return (
    <>
      <Skeleton className="mt-1.5 mb-4.5 h-6.5 w-[46%]" />
      <PaperLayout
        device={device}
        main={<Skeleton className={phone ? 'h-105 w-full rounded-[4px]' : 'h-201.25 w-142.5 rounded-[4px]'} />}
        side={phone ? null : <SkeletonRows rows={9} />}
      />
    </>
  )
}

export default function PaperGolden() {
  const device = usePaperDevice()
  const initial = stateFromUrl()
  const [side, setSide] = useState<Side>(initial === 'backs' ? 'back' : 'front')
  const [sheet, setSheet] = useState(0)

  useDockPlace(PLACE)
  useFramePage()
  const head = <Head device={device} />
  if (initial === 'denied' || initial === 'off') {
    return (
      <div>
        {head}
        {initial === 'denied' ? (
          <PaperCalm title="The school office prints ID cards">
            Only the principal, the vice principal or an organization admin prints a class’s cards. For a lost card, ask the office.
          </PaperCalm>
        ) : (
          <PaperCalm title="ID cards aren’t printed from EdForge here">Student photos and details are on each student’s record.</PaperCalm>
        )}
      </div>
    )
  }
  if (initial === 'error') {
    return (
      <div>
        {head}
        <ErrorState title="Couldn't load the class list" description="Check your connection and try again. Nothing you saved is lost." onRetry={() => undefined} />
      </div>
    )
  }
  if (initial === 'loading') {
    return (
      <>
        {head}
        <Loading device={device} />
      </>
    )
  }

  const back = side === 'back'
  const sides = (
    <PaperSides
      device={device}
      aria-label="Side"
      value={side}
      onChange={setSide}
      options={[
        { value: 'front', label: 'Fronts' },
        { value: 'back', label: 'Backs', icon: <FlipHorizontal2 aria-hidden="true" strokeWidth={1.75} /> },
      ]}
    />
  )

  if (device === 'phone') {
    return (
      <div>
        {head}
        <PaperLead>{LEAD}</PaperLead>
        <OfflineLine className={initial === 'offline' ? 'mt-0 mb-3' : 'my-3.25'} asOf={initial === 'offline' ? '10:31 AM' : '10:48 AM'} offline={initial === 'offline'} />
        <PaperBar>{sides}</PaperBar>
        <PaperPieces>
          {GRADE_9A.slice(0, 3).map((h) => (
            <Card key={h.studentId} holder={h} side={side} width={200} />
          ))}
        </PaperPieces>
        <PaperMore>{`and ${GRADE_9A.length - 3} more, ${SHEETS} sheets in all`}</PaperMore>
        <Side device={device} state={initial} />
      </div>
    )
  }

  const holders = GRADE_9A.slice(sheet * PER_SHEET, sheet * PER_SHEET + PER_SHEET)
  const shown = back ? mirrorRows(holders, 3) : holders
  const label = back ? `Sheet ${sheet + 1}, backs, mirrored` : `Sheet ${sheet + 1}, fronts: ${holders.map((h) => h.name).join(', ')}`
  return (
    <div>
      {head}
      <PaperLayout
        device={device}
        main={
          <PaperMain>
            <PaperBar>
              {sides}
              <SheetPager
                label={`Sheet ${sheet + 1} of ${SHEETS} · ${first(holders[0])} to ${first(holders[holders.length - 1])}`}
                previousLabel="Previous sheet"
                nextLabel="Next sheet"
                first={sheet === 0}
                last={sheet === SHEETS - 1}
                onPrevious={() => setSheet((s) => s - 1)}
                onNext={() => setSheet((s) => s + 1)}
              />
            </PaperBar>
            <PaperSheet key={sheet} device={device} back={back} label={label}>
              {shown.map((h) => (
                <Card key={h.studentId} holder={h} side={side} />
              ))}
            </PaperSheet>
            <PaperHow icon={<FlipHorizontal2 aria-hidden="true" strokeWidth={1.75} />}>
              {back
                ? 'Backs run right to left, so each one lands behind its own front when the stack is turned over on the long edge.'
                : 'Fronts print first, then the backs on the next page, for two-sided printing on the long edge.'}
            </PaperHow>
          </PaperMain>
        }
        side={<Side device={device} state={initial} />}
      />
    </div>
  )
}
