/**
 * The admin, principal and vice principal Today (lens "leader", T2): the lead
 * sentence and its figures, the school day filled to now with each thing on
 * the hour it is due, and beside it what has no hour. Drawn only from the
 * Overview kit; the page's one filled button is the shared button from the
 * forms lane, passed in as `parts.Filled` so this page never draws its own.
 */
import { CircleCheck } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { Skeleton, DaySpine, DaySpineSkeleton, ErrorState, JobChip, OverviewColumns, OverviewLead, OverviewLeadSkeleton, OverviewNeeds, OverviewPair, OverviewPill, OverviewSection, SkeletonRows, SkeletonStatus, useIsPhone, type LeadFigure, type NeedRow, type OverviewRow } from '@edforge/ui'
import type { ItemAction, LeaderRowView } from './model/leader-view'
import { useSaid } from './said'
import { LeaderSideLoading } from './TodayLoading'

export interface TodayParts {
  /** The page's one filled button. */
  Filled: ComponentType<{ to: string; children: ReactNode }>
  /** The student leave requests, decided where they are read; `to` opens them all. */
  Asks?: ComponentType<{ to: string }>
}

interface LeaderBlock {
  key: string
  title: string
  link?: { label: string; to: string }
  summary?: ReactNode
  rows: OverviewRow[]
  foot?: { text?: string; label: string; to: string; aria?: string }
  /** One quiet line in place of rows; `done` marks it with a check. */
  quiet?: { text: string; done?: boolean }
  /** The block couldn't be read: its line in its own place, the rest of Today stays. */
  failed?: { what: string; retry: () => void }
  /** Still being read: its rows' places are held. */
  loading?: boolean
}

export interface LeaderTodayView {
  /** What didn't load and has no block of its own: said above the day, with one way to read it again. */
  unread?: { line: string; retry: () => void }
  /** The day can't be drawn yet: the lead and spine show their skeletons. */
  loading?: boolean
  /** A day with no school: its card stands in place of the figures and the day. */
  closed?: ReactNode
  eyebrow: string
  sentence: string
  /** Where the attendance sentence opens: today's absent students; unset leaves it plain. */
  sentenceHref?: string
  figures: LeadFigure[]
  rows: LeaderRowView[]
  jobs: Array<{ key: string; label: string; icon: ReactNode; to: string }>
  needs: NeedRow[]
  /** Checks that couldn't be read, each said in its own line. */
  unchecked?: { what: string; note?: string; retry: () => void }[]
  blocks: LeaderBlock[]
}

function act(a: ItemAction | undefined, parts: TodayParts): ReactNode {
  if (!a) return undefined
  return a.look === 'filled' ? <parts.Filled to={a.to}>{a.label}</parts.Filled> : <OverviewPill href={a.to}>{a.label}</OverviewPill>
}

export function LeaderToday({ view, parts, sideRef }: { view: LeaderTodayView; parts: TodayParts; /** Watches for the side column coming into view. */ sideRef?: (node: Element | null) => void }) {
  // On a phone the usual jobs sit under the lead, in reach, in one row that scrolls (design today.js).
  const phone = useIsPhone()
  const { said } = useSaid()
  const jobs = view.jobs.length > 0 && (
    <nav aria-label="Your usual jobs" className={phone ? '-mx-4 -mt-1 mb-3.5 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] [&>*]:flex-none' : 'flex flex-wrap gap-2'}>
      {view.jobs.map((j) => <JobChip key={j.key} href={j.to} icon={j.icon}>{said(j.label)}</JobChip>)}
    </nav>
  )
  // Said beside the rows too: a list with one check unread is not the whole list.
  const unchecked = view.unchecked?.length ? view.unchecked.map((u) => <ErrorState key={u.what} size="inline" title={`Couldn't check ${u.what}.${u.note ? ` ${u.note}` : ''}`} onRetry={u.retry} />) : undefined
  // The NightCard stands above LeaderToday for missing boarders and bus alerts; only unread checks show here.
  const urgent = <OverviewNeeds beside={!phone} title="Children to check" rows={[]} error={unchecked} />
  const blocks = view.blocks.map((b) => (
        <OverviewSection
          key={b.key}
          title={said(b.title)}
          link={b.link && { label: b.link.label, href: b.link.to }}
          summary={b.summary}
          rows={b.rows}
          foot={b.foot && { text: b.foot.text, label: b.foot.label, href: b.foot.to }}
          error={b.failed && (
            <ErrorState size="inline" title={`Couldn't load ${b.failed.what}.${view.unread || view.blocks.filter((x) => x.failed).length > 1 ? '' : ' The rest of Today is up to date.'}`} onRetry={b.failed.retry} />
          )}
        >
          {b.loading && <SkeletonStatus><SkeletonRows rows={2} /></SkeletonStatus>}
          {b.quiet && (
            <p className="m-0 flex items-center gap-1.5 text-sm leading-5 text-text-secondary">
              {b.quiet.done && <CircleCheck aria-hidden="true" className="h-4.5 w-4.5 flex-none text-state-success-fg" />}
              {said(b.quiet.text)}
            </p>
          )}
        </OverviewSection>
      ))
  if (view.closed && !view.loading) {
    return (
      <>
        {view.closed}
        {view.unread && <ErrorState size="inline" title={view.unread.line} onRetry={view.unread.retry} />}
        {urgent}
        {jobs}
        <OverviewPair>
          <OverviewNeeds title="Needs you" rows={view.needs} />
          {blocks}
        </OverviewPair>
      </>
    )
  }
  const side = (
    <>
      {/* A mark at the head of the column: what is below it is read once this shows. */}
      <span ref={sideRef} aria-hidden="true" />
      {!phone && urgent}
      {!phone && jobs}
      <OverviewNeeds beside title="Not on the clock" rows={view.needs} />
      {blocks}
    </>
  )
  return (
    <OverviewColumns
      sideLabel="Not tied to a time"
      main={view.loading ? (
        <div aria-busy="true">
          <p className="sr-only" role="status">Loading today…</p>
          <OverviewLeadSkeleton />
          {phone && (
            <div className="-mx-4 mb-3.5 flex gap-2 overflow-hidden px-4">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-9 w-37.5 flex-none" />)}
            </div>
          )}
          <DaySpineSkeleton />
        </div>
      ) : (
        <>
          <OverviewLead eyebrow={view.eyebrow} sentence={view.sentence && said(view.sentence)} sentenceHref={view.sentence ? view.sentenceHref : undefined} figures={view.figures} />
          {view.unread && <ErrorState size="inline" title={view.unread.line} onRetry={view.unread.retry} />}
          {phone && urgent}
          {phone && jobs}
          <DaySpine
            label="The school day, period by period"
            nowWord=", now"
            rows={view.rows.map((r) => ({ ...r, items: r.items.map((it) => ({ key: it.key, title: said(it.title), sub: it.sub, at: it.at, tone: it.tone === 'warning' ? 'warning' : undefined, action: act(it.action, parts), body: it.asks && parts.Asks && it.action ? <parts.Asks to={it.action.to} /> : undefined })) }))}
          />
        </>
      )}
      // The mark stays while loading, so what sits below it is read no later than before.
      side={view.loading && !phone ? <><span ref={sideRef} aria-hidden="true" />{urgent}<LeaderSideLoading /></> : side}
    />
  )
}
