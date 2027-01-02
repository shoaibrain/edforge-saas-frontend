/**
 * Exams (place `exams`, design v2 screens/academics/exams/list): every exam
 * this year in one group, newest first, each on the five stages (Draft,
 * Scheduled, Scoring, Results, Published), with Show presets per stage.
 * Leaders plan an exam from the page head.
 */
import type { ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Award, Check, ChevronRight, Plus, Printer, WifiOff } from 'lucide-react'
import {
  Button,
  EmptyListShape,
  EmptyState,
  ErrorState,
  InlineAlert,
  MobilePageFrame,
  NoAccess,
  OverviewTask,
  PageHero,
  PresetRow,
  SkeletonRows,
  cn,
  useIsPhone,
  useMediaQuery,
  focusRingInset,
  useOnlineStatus,
} from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { STAGE_KEYS, type ExamRow, type ExamStageIndex } from '../../../lib/exams/exams-list'
import { validateExamsSearch } from '../../../lib/exams/search'
import { useExamsList, type EarlierYear } from './useExamsList'

/** One line of the kit's `.lgrp`: a link, with a line above every one but the first. */
const LINE = cn(
  'flex items-center gap-3 border-0 border-t-[0.5px] border-solid border-separator px-4 py-2 text-inherit no-underline first:border-t-0',
  'transition-colors duration-150 hover:bg-[color-mix(in_srgb,rgb(var(--background-tertiary))_50%,transparent)]',
  focusRingInset,
)

/** The date block: the exam layer's fill for exams ahead or being scored, an outline once they are past. */
function DateLead({ row }: { row: ExamRow }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex min-h-12 w-16 flex-none flex-col items-center justify-center rounded-xl leading-[1.15]',
        row.filled
          ? 'bg-[var(--layer-exams-fill)] text-[rgb(var(--area-academics-ink))]'
          : 'text-text-secondary shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
      )}
    >
      {row.day && <b className={cn('text-lg font-bold leading-5.5 tabular-nums', !row.filled && 'text-text-primary')}>{row.day}</b>}
      <span className="text-2xs leading-[1.45]">{row.month}</span>
    </span>
  )
}

/** Where the exam is on its five stages: one short bar per stage, filled up to this one. */
function StageMini({ stage, label }: { stage: ExamStageIndex; label: string }) {
  return (
    <span className="flex w-42.5 flex-col gap-1">
      <span className="flex gap-0.75" aria-hidden="true">
        {STAGE_KEYS.map((key, i) => (
          <i key={key} className={cn('h-1.5 w-5.5 rounded-full', i <= stage ? 'bg-text-secondary' : 'bg-[rgb(var(--track))]')} />
        ))}
      </span>
      <span className="text-xs text-text-secondary">{label}</span>
    </span>
  )
}

/** One exam, opening its page: the kit's `.li` in a `.lgrp`, a line above every row but the first. */
function ExamLine({ row, stage }: { row: ExamRow; stage?: ReactNode }) {
  return (
    <a href={`/academics/exams/${encodeURIComponent(row.id)}`} className={cn(LINE, 'min-h-18')}>
      <DateLead row={row} />
      <span className="min-w-0 flex-1">
        <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{row.name}</span>
        <span className="block text-phone-footnote leading-4.5 text-text-secondary">{row.sub}</span>
        {row.dates && <span className="hidden text-phone-footnote leading-4.5 text-text-secondary print:block">{row.dates}</span>}
        {row.note && (
          <span className={cn('block text-phone-footnote leading-4.5', row.note.tone === 'warn' ? 'text-state-warning-fg' : 'text-text-secondary')}>
            {row.note.text}
          </span>
        )}
      </span>
      {stage}
      <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary print:hidden" />
    </a>
  )
}

/** The years before this one, each opening its own list (drawn once a school has them). */
function EarlierYears({ years, onOpen, words }: { years: EarlierYear[]; onOpen: (id: string) => void; words: { title: string; year: (y: EarlierYear) => string; sub: (y: EarlierYear) => string } }) {
  return (
    <section aria-labelledby="exams-earlier" className="mb-6 print:hidden">
      <h2 id="exams-earlier" className="mx-1 mb-2 mt-7 font-display text-lg font-semibold leading-6.5 text-text-primary [font-variation-settings:'wdth'_88]">
        {words.title}
      </h2>
      <div className="overflow-hidden rounded-xl bg-background-secondary">
        {years.map((y) => (
          <a
            key={y.id}
            href={`/academics/exams?year=${encodeURIComponent(y.id)}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
              e.preventDefault()
              onOpen(y.id)
            }}
            className={cn(LINE, 'min-h-14')}
          >
            <span aria-hidden="true" className="w-13 flex-none text-lg font-bold leading-5.5 tracking-[-0.01em] text-text-primary tabular-nums">
              {y.label}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-phone-subhead font-semibold leading-5 text-text-primary">{words.year(y)}</span>
              <span className="block text-phone-footnote leading-4.5 text-text-secondary">{words.sub(y)}</span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />
          </a>
        ))}
      </div>
    </section>
  )
}

/** The five stages in the leader's card: done ones checked, the current one ringed (rt.js A.steps). */
function StageSteps({ stage, labels, phone, words }: { stage: ExamStageIndex; labels: string[]; phone: boolean; words: { label: string; of: string } }) {
  if (phone)
    return (
      <div role="group" aria-label={words.label} className="flex flex-col gap-1">
        <span className="flex gap-0.75" aria-hidden="true">
          {labels.map((l, i) => (
            <i key={l} className={cn('h-1.5 flex-1 rounded-full', i <= stage ? 'bg-text-secondary' : 'bg-[rgb(var(--track))]')} />
          ))}
        </span>
        <span className="text-phone-footnote leading-4.5">
          <b className="font-semibold">{labels[stage]}</b> <span className="text-text-secondary">· {words.of}</span>
        </span>
      </div>
    )
  return (
    <ol aria-label={words.label} className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
      {labels.map((l, i) => (
        <li key={l} aria-current={i === stage ? 'step' : undefined} className="contents">
          {i > 0 && <span aria-hidden="true" className="h-[1.5px] w-5 bg-[rgb(var(--separator))]" />}
          <span
            className={cn(
              'flex items-center gap-1.5 text-sm leading-5.5',
              i < stage ? 'text-text-secondary' : i === stage ? 'font-semibold text-text-primary' : 'text-text-tertiary',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid h-5 w-5 flex-none place-items-center rounded-full',
                i < stage
                  ? 'border-[1.5px] border-solid border-text-secondary bg-text-secondary text-background-secondary'
                  : i === stage
                    ? 'border-2 border-solid border-text-primary'
                    : 'border-[1.5px] border-solid border-text-tertiary',
              )}
            >
              {i < stage && <Check className="h-3 w-3" strokeWidth={3} />}
            </span>
            {l}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** "Winter term exams start", "Send-up Exam starts": the English verb follows the exam's name. */
const plural = (name: string) => (/exams$/i.test(name.trim()) ? 'Plural' : '')

export function YearExams() {
  const { t, i18n } = useAcademicsI18n()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const list = useExamsList(validateExamsSearch(useSearch({ strict: false }) as Record<string, unknown>).year)
  const online = useOnlineStatus()
  const num = (n: number) => new Intl.NumberFormat(i18n.language).format(n)
  const stageLabel = (stage: ExamStageIndex) => t(`examsList.stages.${STAGE_KEYS[stage]}`)

  const plan = () => void navigate({ to: '/exams/plan' })
  const canPlan = list.canPlan && list.state === 'ready'
  // A tablet in the hand has the dock, as a phone does: the job is the dock's pill, never a head button (kit contextDock).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const docked = phone || touch
  useDockPlace(docked ? { shape: 'list', kind: 'Exam', jobs: canPlan ? { [t('examsList.plan')]: { onPress: plan, icon: Plus, enabled: online } } : undefined } : null)

  // The drawing puts it on a desktop's page head, for leaders.
  const print = !docked && list.lead && list.state === 'ready'

  const sub =
    list.state === 'ready'
      ? t('examsList.sub', { year: list.yearLabel, count: list.total, n: num(list.total) })
      : list.yearLabel
        ? t('examsList.subEmpty', { year: list.yearLabel })
        : undefined

  let body
  if (list.state === 'denied') body = <NoAccess level={2} title={t('examsList.deny.what')} who={t('examsList.deny.who')} />
  else if (list.state === 'error') body = <ErrorState title={t('examsList.error')} description={t('examsList.errorBody')} onRetry={list.retry} />
  else if (list.state === 'loading') body = <SkeletonRows rows={6} />
  else if (list.state === 'empty') {
    // The kit's empty block (`errcard`), so its button is the states' own.
    const block = (
      <EmptyState
        size={phone ? 'page' : 'inline'}
        icon={<Award aria-hidden="true" />}
        title={t('examsList.empty.title')}
        description={t('examsList.empty.body')}
        action={
          list.canPlan ? (
            <button type="button" className="ef-btn filled" onClick={plan}>
              <Plus aria-hidden="true" />
              {t('examsList.plan')}
            </button>
          ) : undefined
        }
      />
    )
    body = phone ? block : <EmptyListShape columns={(['exam', 'dates', 'classes', 'stage'] as const).map((c) => t(`examsList.empty.columns.${c}`))}>{block}</EmptyListShape>
  } else
    body = (
      <>
        {(!online || list.stale) && list.updatedAt > 0 && (
          <InlineAlert variant="neutral" icon={<WifiOff className="text-text-secondary" />} className={cn('offline-line', phone ? '-mb-1' : 'mb-4')}>
            {t('examsList.offline', { time: formatSchoolTime(new Date(list.updatedAt), { language: i18n.language }) })}
          </InlineAlert>
        )}
        {list.next && (
          <OverviewTask
            className="mb-6 print:hidden"
            eyebrow={<span className="leading-5.5">{t('examsList.next.eyebrow')}</span>}
            title={
              list.next.days <= 0
                ? t(`examsList.next.today${plural(list.next.row.name)}`, { name: list.next.row.name })
                : t(`examsList.next.inDays${plural(list.next.row.name)}`, { name: list.next.row.name, count: list.next.days, n: num(list.next.days) })
            }
            extra={
              <div className="mt-2 flex flex-col gap-1">
                <StageSteps
                  stage={list.next.row.stage}
                  labels={STAGE_KEYS.map((k) => t(`examsList.stages.${k}`))}
                  phone={phone}
                  words={{ label: t('examsList.stage'), of: t('examsList.stepOf', { n: num(list.next.row.stage + 1), total: num(STAGE_KEYS.length) }) }}
                />
              </div>
            }
          />
        )}
        <PresetRow
          label={t('examsList.presets')}
          items={list.presets.map((p) => ({ value: p.key, label: p.key === 'all' ? t('examsList.all') : t(`examsList.stages.${p.key}`), count: p.count }))}
          value={list.preset}
          onChange={(v) => list.setPreset(v as typeof list.preset)}
          className="mb-3 print:hidden"
        />
        <section aria-label={t('examsList.title')} className={cn('overflow-hidden rounded-xl bg-background-secondary', !list.earlier.length && 'mb-6')}>
          {list.rows.map((row) => (
            <ExamLine key={row.id} row={row} stage={phone ? undefined : <StageMini stage={row.stage} label={stageLabel(row.stage)} />} />
          ))}
        </section>
        {list.earlier.length > 0 && (
          <EarlierYears
            years={list.earlier}
            onOpen={(year) => void navigate({ to: '/exams', search: { year } })}
            words={{
              title: t('examsList.earlierYears.title'),
              year: (y) => t('examsList.subEmpty', { year: y.label }),
              sub: (y) => t(y.allPublished ? 'examsList.earlierYears.allPublished' : 'examsList.earlierYears.exams', { count: y.count, n: num(y.count) }),
            }}
          />
        )}
        {list.earlierFailed && <ErrorState title={t('examsList.error')} description={t('examsList.errorBody')} onRetry={list.retryEarlier} />}
      </>
    )

  if (phone)
    return (
      <MobilePageFrame chrome="root" title={t('examsList.title')} state="ready" className="bg-transparent">
        {/* The line sits right under the school's name, as the frame's (kit `.lsub`). */}
        {sub && <p className="-mb-1.25 -mt-3 text-phone-subhead leading-5.5 text-text-secondary">{sub}</p>}
        {body}
      </MobilePageFrame>
    )

  return (
    <div className="flex flex-col">
      <FrameMargins />
      <PageHero
        variant="page"
        className="md:pb-5"
        title={t('examsList.title')}
        description={sub}
        descriptionBelow
        menu={
          (print || (canPlan && !docked)) && (
            <div className="flex items-center gap-2 print:hidden">
              {print && (
                <Button variant="plain" onClick={() => window.print()}>
                  <Printer aria-hidden="true" />
                  {t('examsList.print')}
                </Button>
              )}
              {canPlan && !docked && (
                <Button onClick={plan} disabled={!online}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t('examsList.plan')}
                </Button>
              )}
            </div>
          )
        }
      />
      <div className="flex flex-col">{body}</div>
    </div>
  )
}

/** The frame draws the kit's page margins around the list on a desktop and an iPad; a phone's frame has its own. */
function FrameMargins() {
  useFramePage()
  return null
}
