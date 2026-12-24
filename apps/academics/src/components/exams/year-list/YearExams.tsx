/**
 * Exams (place `exams`, design v2 screens/academics/exams/list): every exam
 * this year in one group, newest first, each on the five stages (Draft,
 * Scheduled, Scoring, Results, Published), with Show presets per stage.
 * Leaders plan an exam from the page head.
 */
import { useNavigate } from '@tanstack/react-router'
import { Award, Check, Plus, WifiOff } from 'lucide-react'
import {
  Button,
  EmptyState,
  ErrorState,
  InlineAlert,
  MobilePageFrame,
  NoAccess,
  OverviewTask,
  PageHero,
  PresetRow,
  RecordGroup,
  RecordRow,
  SkeletonRows,
  cn,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
} from '@edforge/ui'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolTime } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { STAGE_KEYS, type ExamRow, type ExamStageIndex } from '../../../lib/exams/exams-list'
import { useExamsList } from './useExamsList'

/** The date block: the exam layer's fill for exams ahead or being scored, an outline once they are past. */
function DateLead({ row }: { row: ExamRow }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex min-h-12 w-16 flex-none flex-col items-center justify-center rounded-xl leading-[1.15]',
        row.filled
          ? 'bg-[color-mix(in_srgb,rgb(var(--area-academics-mark))_30%,rgb(var(--background-secondary)))] text-[rgb(var(--area-academics-ink))]'
          : 'text-text-secondary shadow-[inset_0_0_0_1px_rgb(var(--separator))]',
      )}
    >
      {row.day && <b className={cn('text-lg font-bold leading-5.5 tabular-nums', !row.filled && 'text-text-primary')}>{row.day}</b>}
      <span className="text-2xs">{row.month}</span>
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
        <span className="text-phone-footnote">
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
              'flex items-center gap-1.5 text-sm',
              i < stage ? 'text-text-secondary' : i === stage ? 'font-semibold text-text-primary' : 'text-text-tertiary',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid h-5 w-5 flex-none place-items-center rounded-full',
                i < stage
                  ? 'bg-text-secondary text-background-secondary'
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
  const list = useExamsList()
  const online = useOnlineStatus()
  const num = (n: number) => new Intl.NumberFormat(i18n.language).format(n)
  const stageLabel = (stage: ExamStageIndex) => t(`examsList.stages.${STAGE_KEYS[stage]}`)

  const plan = () => void navigate({ to: '/exams/plan' })
  const canPlan = list.canPlan && list.state === 'ready'
  // A tablet in the hand has the dock, as a phone does: the job is the dock's pill, never a head button (kit contextDock).
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const docked = phone || touch
  useDockPlace(docked ? { shape: 'list', kind: 'Exam', jobs: canPlan ? { [t('examsList.plan')]: { onPress: plan, icon: Plus } } : undefined } : null)

  const sub =
    list.state === 'ready'
      ? t('examsList.sub', { year: list.yearLabel, count: list.total, n: num(list.total) })
      : list.yearLabel
        ? t('examsList.subEmpty', { year: list.yearLabel })
        : undefined

  let body
  if (list.state === 'denied') body = <NoAccess level={2} title={t('examsList.deny.what')} who={t('examsList.deny.who')} />
  else if (list.state === 'error') body = <ErrorState title={t('examsList.error')} onRetry={list.retry} />
  else if (list.state === 'loading') body = <SkeletonRows rows={6} />
  else if (list.state === 'empty')
    body = (
      <EmptyState
        size="page"
        icon={<Award aria-hidden="true" />}
        title={t('examsList.empty.title')}
        description={t('examsList.empty.body')}
        action={
          list.canPlan ? (
            <Button onClick={plan}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('examsList.plan')}
            </Button>
          ) : undefined
        }
      />
    )
  else
    body = (
      <>
        {(!online || list.stale) && list.updatedAt > 0 && (
          <InlineAlert variant="neutral" icon={<WifiOff />} className="offline-line mb-4">
            {t('studentsList.offlineLine', { time: formatSchoolTime(new Date(list.updatedAt), { language: i18n.language }) })}
          </InlineAlert>
        )}
        {list.next && (
          <OverviewTask
            className="mb-6"
            eyebrow={t('examsList.next.eyebrow')}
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
          className="mb-3"
        />
        <RecordGroup aria-label={t('examsList.title')}>
          {list.rows.map((row) => (
            <RecordRow
              key={row.id}
              href={`/academics/exams/${encodeURIComponent(row.id)}`}
              lead={<DateLead row={row} />}
              title={row.name}
              sub={row.sub}
              after={
                <>
                  {row.note && (
                    <span className={cn('block text-phone-footnote leading-4.5', row.note.tone === 'warn' ? 'text-state-warning-fg' : 'text-text-secondary')}>
                      {row.note.text}
                    </span>
                  )}
                </>
              }
              value={phone ? undefined : <StageMini stage={row.stage} label={stageLabel(row.stage)} />}
              className="min-h-18"
            />
          ))}
        </RecordGroup>
        {!phone && (
          <Button variant="plain" className="mt-3 self-start" onClick={() => void navigate({ to: '/exams', search: { view: 'table' } as never })}>
            {t('examsList.oldTable')}
          </Button>
        )}
      </>
    )

  if (phone)
    return (
      <MobilePageFrame chrome="root" title={t('examsList.title')} state="ready">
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
          canPlan && !docked && (
            <Button onClick={plan}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('examsList.plan')}
            </Button>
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
