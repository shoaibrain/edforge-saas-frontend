/**
 * Exams (/academics/exams, AC-11). Route trace: shell `academicsRoute`
 * (/academics/$) → academics `examsRoute` (/exams) → `ExamsModule`
 * (routes/exams/index.tsx) → this page, on every width.
 *
 * Where every exam this year is in its life: one table (FS-13/14, sheet S-3)
 * whose rows lead with the start date in the school's calendar and carry the
 * five-step lifecycle, presets by stage, the next exam above it for leads, and
 * the earlier years below it, each opening that year's exams. A row opens its
 * quick look beside the table; on a phone it opens the exam. A year with no
 * exams, and a list that didn't load, are drawn whole as the frame draws them
 * (no toolbar): the empty list in its columns, the error card.
 *
 * Reads: the academic years, and the year's exams (`GET /academics/exams`),
 * with marking progress where the school reads it. Earlier years are counted
 * from their own exam lists.
 */
import { useCallback, useMemo, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueries } from '@tanstack/react-query'
import { Award, Download, Plus } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { navigateApp } from '@edforge/config/school-context-channel'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  MobilePageFrame,
  NoAccess,
  OfflineBanner,
  PageHeader,
  PageShell,
  TableBeside,
  listStateOf,
  useIsPhone,
  usePageActions,
  useTableUrlState,
  type ListSearch,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { formatSchoolDate } from '@edforge/date-utils'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { examsSheet, examGrades, type ExamsPersona } from '../../components/exams/list/examsSheet'
import { ExamQuickLook } from '../../components/exams/list/ExamQuickLook'
import { ExamsEmpty } from '../../components/exams/list/ExamsEmpty'
import { EarlierYears, NextExam, type EarlierYear } from '../../components/exams/list/YearParts'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useYearExams, yearExamsQuery } from '../../hooks/useExams'
import { useAcademicYears } from '../../hooks/useSchool'
import { useYearLabel } from '../../hooks/useYearLabel'
import { nextExam, orderExams, owesMarks, stageCounts } from '../../lib/exams/exam-list'
import type { DetailTab } from '../../lib/exams/search'
import { downloadCsv } from '../../lib/school/classrooms'
import { useAcademicsI18n } from '../../lib/i18n'

export function ExamsPage() {
  const { t, formatNumber } = useAcademicsI18n()
  const k = useCallback((key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o), [t])
  const navigate = useNavigate()
  const raw = useSearch({ strict: false }) as Record<string, unknown>
  const ctx = useExamsContext({ list: true })
  const phone = useIsPhone()
  const yearLabel = useYearLabel()
  const persona: ExamsPersona = ctx.perms.create || ctx.perms.transition ? 'lead' : ctx.perms.enterMarks ? 'teacher' : 'reader'

  const years = useAcademicYears(ctx.schoolId, ctx.perms.view)
  const current = ctx.year
  const earlier = useMemo(
    () => (current ? (years.data ?? []).filter((y) => y.yearId !== current.yearId && y.startDate < current.startDate).sort((a, b) => b.startDate.localeCompare(a.startDate)) : []),
    [years.data, current],
  )

  const go = useCallback((next: ListSearch) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }), [navigate])
  const exportRows = useCallback(
    (rows: readonly ExamResponseDto[]) => {
      const head = (['name', 'type', 'grades', 'start', 'end', 'stage'] as const).map((c) => k(`export.${c}`))
      const day = (d: string) => formatSchoolDate(d, 'numeric', { calendar: ctx.calendar, language: 'en' })
      const body = rows.map((e) => [e.examName, t(`examModule.types.${e.examType}`), examGrades(t, e.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel), day(e.startDate), day(e.endDate), k(`stage.${e.status}`)])
      downloadCsv([head, ...body].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n', `exams-${ctx.today}.csv`)
    },
    [k, t, ctx.calendar, ctx.gradeOrder, ctx.gradeLabel, ctx.today],
  )
  const openExam = useCallback(
    (exam: ExamResponseDto, tab?: DetailTab) => void navigate({ to: '/exams/$examId', params: { examId: exam.examId }, search: (tab ? { tab } : {}) as never }),
    [navigate],
  )

  const sheet = useMemo(
    () =>
      examsSheet({
        t,
        formatNumber,
        persona,
        calendar: ctx.calendar,
        lang: ctx.lang,
        gradeOrder: ctx.gradeOrder,
        gradeLabel: ctx.gradeLabel,
        years: earlier.map((y) => ({ value: y.yearId, label: yearLabel(y) })),
        currentYear: yearLabel(current),
        enterMarks: (e) => (
          <Button size="sm" variant="secondary" onClick={() => openExam(e, 'marks')}>
            {k('enterMarks')}
          </Button>
        ),
      }),
    [t, formatNumber, persona, ctx.calendar, ctx.lang, ctx.gradeOrder, ctx.gradeLabel, earlier, yearLabel, current, openExam, k],
  )
  const url = useTableUrlState(raw, go, sheet)

  const picked = url.filter('year')
  const shownYear = earlier.find((y) => y.yearId === picked) ?? current
  const yearId = shownYear?.yearId ?? ''
  const viewingEarlier = !!current && yearId !== current.yearId
  const year = useYearExams(ctx.schoolId, yearId, ctx.perms.view && !!yearId, { progress: true })
  const exams = useMemo(() => orderExams(year.data?.items ?? []), [year.data])
  const preset = url.preset
  const rows = useMemo(() => (preset === 'owed' ? exams.filter(owesMarks) : preset ? exams.filter((e) => e.status === preset) : exams), [exams, preset])
  const counts = useMemo(() => ({ ...stageCounts(exams), owed: exams.filter(owesMarks).length }), [exams])

  const earlierReads = useQueries({
    queries: earlier.map((y) => ({ ...yearExamsQuery(ctx.schoolId, y.yearId), enabled: ctx.perms.view && !viewingEarlier })),
  })
  const earlierYears: EarlierYear[] = earlier.map((y, i) => {
    const items = earlierReads[i]?.data?.items
    return { id: y.yearId, label: yearLabel(y), count: items?.length, allPublished: items?.every((e) => e.status === 'published') }
  })

  const openId = url.query.sel
  const open = openId ? exams.find((e) => e.examId === openId) : undefined
  const next = persona === 'lead' && !viewingEarlier ? nextExam(exams, ctx.today) : undefined

  const refused = !ctx.perms.view || readApiError(year.error).status === 403
  const plan = persona === 'lead' && !viewingEarlier ? () => void navigate({ to: '/exams/new', search: {} as never }) : undefined
  const sub = exams.length > 0 ? k('sub', { year: yearLabel(shownYear), count: exams.length, value: formatNumber(exams.length) }) : k('subEmpty', { year: yearLabel(shownYear) })

  if (!ctx.yearLoading && !current) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>

  if (refused && !year.isLoading)
    return (
      <ExamsFrame title={k('title')} sub={k('subEmpty', { year: yearLabel(shownYear) })}>
        <NoAccess level={2} title={k('deny.title')} who={k('deny.body')} back={{ label: k('deny.back'), href: '/home', onClick: () => navigateApp('/home') }} />
      </ExamsFrame>
    )

  const loading = year.isLoading || ctx.yearLoading
  const failed = !loading && year.isError && exams.length === 0
  const none = !loading && !year.isError && exams.length === 0 && !viewingEarlier
  if (failed || none)
    return (
      <ExamsFrame title={k('title')} sub={sub}>
        {failed ? (
          <ErrorState title={k('error')} onRetry={() => void year.refetch()} />
        ) : (
          <ExamsEmpty
            phone={phone}
            columns={[k('columns.exam'), k('columns.dates'), k('columns.classes'), k('columns.stage')]}
            title={k('empty.title')}
            body={k('empty.body')}
            action={
              plan ? (
                <Button onClick={plan}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {k('plan')}
                </Button>
              ) : undefined
            }
          />
        )}
      </ExamsFrame>
    )

  const state = listStateOf({ loading, error: year.isError ? (year.error ?? true) : undefined, count: rows.length, filtered: exams.length > 0 && !!preset })
  const empty =
    state === 'empty' ? (
      <div className="rounded-2xl bg-background-secondary">
        <EmptyState
          icon={<Award className="h-6 w-6" aria-hidden="true" />}
          title={k('empty.year')}
        />
      </div>
    ) : undefined

  return (
    <ExamsFrame
      title={k('title')}
      sub={sub}
      action={plan && exams.length > 0 ? { label: k('plan'), short: k('planShort'), onPress: plan } : undefined}
    >
      <OfflineBanner message={k('offline')} className="rounded-xl" />
      {next && <NextExam exam={next} today={ctx.today} onOpen={() => (phone ? openExam(next) : url.select(next.examId))} />}
      <TableBeside
        kind="quick"
        side={
          open && !phone ? (
            <ExamQuickLook
              exam={open}
              persona={persona}
              canPublish={ctx.perms.publishCards && ctx.perms.transition}
              today={ctx.today}
              calendar={ctx.calendar}
              lang={ctx.lang}
              gradeOrder={ctx.gradeOrder}
              gradeLabel={ctx.gradeLabel}
              onClose={() => {
                url.select(undefined)
                requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(open.examId)}"]`)?.focus())
              }}
              onOpen={(tab) => openExam(open, tab)}
            />
          ) : undefined
        }
      >
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={year.data ? counts : undefined}
          total={exams.length}
          more={persona === 'lead' ? [{ label: k('export.label'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: () => exportRows(rows), disabled: rows.length === 0 }] : undefined}
          openId={openId}
          onOpen={(row) => (!row ? url.select(undefined) : phone ? openExam(row) : url.select(row.examId === openId ? undefined : row.examId))}
          view={raw.view === 'cards' ? 'cards' : 'list'}
          onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined } as ListSearch)}
          state={state}
          stateView={empty}
          cause={preset ? (preset === 'owed' ? k('owed') : k(`stage.${preset}`)) : undefined}
          onRetry={() => void year.refetch()}
        />
      </TableBeside>
      {!viewingEarlier && earlierYears.length > 0 && <EarlierYears years={earlierYears} onOpen={(id) => url.setFilter('year', id)} />}
    </ExamsFrame>
  )
}

/**
 * The page's title, its one line and its one action, the same place on every
 * Academics list. The action goes to the shell's top bar where it can (FS-7),
 * and the head leaves it out there.
 */
function ExamsFrame({ title, sub, action, children }: { title: string; sub: string; action?: { label: string; short: string; onPress: () => void }; children: ReactNode }) {
  const phone = useIsPhone()
  const inBar = usePageActions(action ? [{ label: action.label, short: action.short, kind: 'filled', icon: Plus, onPress: action.onPress }] : null, { ipadAtRest: true })
  const button =
    action && !inBar ? (
      <Button onClick={action.onPress} size={phone ? 'sm' : undefined} className="flex-none whitespace-nowrap">
        <Plus className="h-4 w-4" aria-hidden="true" />
        {phone ? action.short : action.label}
      </Button>
    ) : undefined
  if (phone)
    return (
      <MobilePageFrame chrome="root" title={title}>
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 min-w-0 truncate text-phone-subhead text-text-secondary">{sub}</p>
          {button}
        </div>
        {children}
      </MobilePageFrame>
    )
  return (
    <PageShell as="div" width="full" className="flex flex-col gap-6 px-8 py-6">
      <PageHeader title={title} description={sub} actions={button} />
      {children}
    </PageShell>
  )
}
