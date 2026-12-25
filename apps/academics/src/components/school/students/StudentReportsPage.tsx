/**
 * Student reports (/students/reports): the official returns in the reporting
 * body's format (for archetypes that have one), with "Before you generate",
 * versions and their status (made → submitted → verified), this year's
 * submissions, and the everyday lists the office prints, built in the browser.
 *
 * The census counts this year's enrollments, so pending admissions are never
 * in it; test records that are enrolled are, so making it waits until they
 * are removed or the user ticks to count them.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ClipboardList, Contact, Download, FileSpreadsheet, Repeat } from 'lucide-react'
import { Button, Checkbox, DateInput, Select, cn } from '@edforge/ui'
import { useTenantContext } from '@edforge/forms'
import { usePersonas, useResourcePermissions } from '@edforge/abac'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { readApiError } from '@edforge/api-client/errors'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { downloadCsv } from '../../../lib/school/classrooms'
import { longDate } from '../../../lib/school-date'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { useAcademicYears, useCurrentAcademicYear, useSchoolProfile } from '../../../hooks/useSchool'
import { useMovements } from '../../../hooks/useEnrollments'
import { getEveryGuardian } from '../../../services/academics.service'
import {
  useCreateReportingSnapshot,
  usePreflightReportingSnapshot,
  useReportingSnapshotDownload,
  useReportingSnapshotPoll,
  useReportingSnapshots,
  useTransitionReportingSnapshot,
} from '../../../hooks/useReportingSnapshots'
import { triggerBrowserDownload } from '../../reports/government-reports.helpers'
import type { PreflightReportingSnapshotResponse, ReportingSnapshot, ReportingTemplateId } from '../../reports/government-reports.types'
import { censusCheck, classListCsv, daysBetween, directoryPhones, guardianContactsCsv, latestReturn, movementsCsv, submissions, yearDigits } from '../../../lib/school/reports'
import { MOVEMENTS_MAX_DAYS } from '../../../types/wave1'
import { YearChip } from '../YearChip'
import { gradeName } from '../curriculum/labels'
import { useAllStudents, useStudentClassrooms } from './useStudentsData'
import { ScreenNoAccess } from '../../common/ScreenNoAccess'

type Translate = (key: string, values?: Record<string, unknown>) => string

const RETURNS: readonly { key: 'census' | 'outcomes'; templateId: ReportingTemplateId }[] = [
  { key: 'census', templateId: 'IEMIS_NPL_CEHRD_FLASH_I' },
  { key: 'outcomes', templateId: 'IEMIS_NPL_CEHRD_FLASH_II' },
]

const STATUS_PILL: Record<ReportingSnapshot['status'], string> = {
  generating: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  generated: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  submitted: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  verified: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  failed: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
}

function Pill({ status, t }: { status: ReportingSnapshot['status']; t: Translate }) {
  return <span className={cn('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold', STATUS_PILL[status])}>{t(`school.students.report.status.${status}`)}</span>
}

function H2({ id, children }: { id: string; children: ReactNode }) {
  return <h2 id={id} className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{children}</h2>
}

export function StudentReportsPage() {
  const personas = usePersonas(undefined, useActiveSchoolId())
  if (!personas.some((p) => p === 'admin' || p === 'principal')) return <ScreenNoAccess screen="reports" />
  return <StudentReports />
}

function StudentReports() {
  const { t } = useAcademicsI18n()
  const schoolId = useActiveSchoolId() || ''
  const archetype = useTenantContext().archetype ?? null
  const perms = useResourcePermissions('students')
  const calendarSystem = getSchoolContext().resolvedSettings?.calendarSystem ?? 'gregorian'
  // NET-5 (#752): the roster only; the Students tab's rates, families and checks are not read here.
  const data = useAllStudents(schoolId)
  const { data: profile } = useSchoolProfile(schoolId)
  const yearLabel = useYearLabel()
  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(
    () => [...(yearsQuery.data ?? [])].sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '')).map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: !!y.isCurrent, startDate: y.startDate, endDate: y.endDate })),
    [yearsQuery.data],
  )
  const [yearId, setYearId] = useState<string | null>(null)
  const year = years.find((y) => y.yearId === yearId) ?? years.find((y) => y.isCurrent) ?? years.at(0) ?? null
  const yearBs = year ? yearDigits(year.name) : null
  const yearText = (year ? yearLabel(year) : '') || yearBs || ''

  const official = archetype === 'PABSON'
  const snapshotsQuery = useReportingSnapshots({ schoolId }, official && !!profile?.emisSchoolCode)
  const snapshots = useMemo(() => snapshotsQuery.data?.snapshots ?? [], [snapshotsQuery.data])
  const generating = snapshots.find((s) => s.status === 'generating' && !s.dryRun)
  useReportingSnapshotPoll(schoolId || null, generating?.snapshotId ?? null)
  const list = yearBs ? submissions(snapshots, yearBs) : []

  return (
    <div className="min-h-full bg-[rgb(var(--background-primary))] px-6 py-5">
      <Link to="/students" search={{} as never} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('school.students.add.back')}
      </Link>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold text-[rgb(var(--text-primary))]">{t('school.students.report.title')}</h1>
          <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">{t(official ? 'school.students.report.subtitle' : 'school.students.report.subtitleLists')}</p>
        </div>
        {year && <YearChip years={years} value={year.yearId} onChange={setYearId} />}
      </div>

      <div className="mt-5 flex flex-col gap-6">
        {official && (
          <section aria-labelledby="rep-official-h" className="flex flex-col gap-3">
            <H2 id="rep-official-h">{t('school.students.report.official')}</H2>
            {!profile?.emisSchoolCode ? (
              <p role="note" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.report.needsCode')}</p>
            ) : !yearBs ? (
              <p role="note" className="rounded-2xl bg-[rgb(var(--background-secondary))] px-5 py-4 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.report.noYearNumber', { year: year?.name ?? '' })}</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                {RETURNS.map((r) => (
                  <ReturnCard key={r.key} kind={r.key} templateId={r.templateId} yearBs={yearBs} yearText={yearText} latest={latestReturn(snapshots, r.templateId, yearBs)} schoolId={schoolId} students={data.students} canEdit={!!perms.edit} calendarSystem={calendarSystem} t={t} />
                ))}
              </div>
            )}
          </section>
        )}

        <section aria-labelledby="rep-lists-h" className="flex flex-col gap-3">
          <H2 id="rep-lists-h">{t('school.students.report.lists')}</H2>
          <EverydayLists schoolId={schoolId} yearStart={year?.startDate} calendarSystem={calendarSystem} t={t} />
        </section>

        {official && yearBs && list.length > 0 && (
          <section aria-labelledby="rep-subs-h" className="flex flex-col gap-3">
            <H2 id="rep-subs-h">{t('school.students.report.submissions', { year: yearText })}</H2>
            <ul className="flex flex-col divide-y divide-[rgb(var(--border-secondary))] rounded-2xl bg-[rgb(var(--background-secondary))]">
              {list.map((s) => (
                <li key={s.snapshotId} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <span className="min-w-0 flex-1">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{t(`school.students.report.${s.templateId === 'IEMIS_NPL_CEHRD_FLASH_I' ? 'census' : 'outcomes'}.title`, { year: s.academicYearBs === yearBs ? yearText : s.academicYearBs })}</b>
                    {s.superseded && <span className="text-[rgb(var(--text-tertiary))]"> {t('school.students.report.earlier')}</span>}
                    <span className="text-[rgb(var(--text-secondary))]"> · {t('school.students.report.rows', { count: s.rowCount ?? 0 })} · {t('school.students.report.madeOn', { date: longDate((s.generatedAt ?? s.createdAt).slice(0, 10), calendarSystem) })}</span>
                  </span>
                  <Pill status={s.status} t={t} />
                </li>
              ))}
            </ul>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.report.flow')}</p>
          </section>
        )}
      </div>
    </div>
  )
}

function ReturnCard({
  kind,
  templateId,
  yearBs,
  yearText,
  latest,
  schoolId,
  students,
  canEdit,
  calendarSystem,
  t,
}: {
  kind: 'census' | 'outcomes'
  templateId: ReportingTemplateId
  yearBs: string
  yearText: string
  latest: ReportingSnapshot | null
  schoolId: string
  students: Parameters<typeof censusCheck>[0]
  canEdit: boolean
  calendarSystem: string
  t: Translate
}) {
  const preflight = usePreflightReportingSnapshot()
  const create = useCreateReportingSnapshot()
  const download = useReportingSnapshotDownload()
  const transition = useTransitionReportingSnapshot()
  const [checked, setChecked] = useState<PreflightReportingSnapshotResponse | null>(null)
  const [countTests, setCountTests] = useState(false)
  const census = kind === 'census' ? censusCheck(students) : null
  const testsBlock = !!census && census.tests.length > 0 && !countTests
  const blocked = testsBlock || (checked !== null && !checked.canProceed)
  const status = latest?.status ?? null
  const hasFile = status === 'generated' || status === 'submitted' || status === 'verified'
  useEffect(() => setChecked(null), [yearBs])

  const make = async () => {
    await create.mutateAsync({ templateId, academicYearBs: yearBs, schoolId })
    setChecked(null)
  }
  const check = async () => setChecked(await preflight.mutateAsync({ templateId, academicYearBs: yearBs, schoolId }))
  const get = async () => {
    if (!latest) return
    const res = await download.mutateAsync({ snapshotId: latest.snapshotId, schoolId })
    triggerBrowserDownload(res.url, res.fileName)
  }
  const mark = (nextStatus: 'submitted' | 'verified') => latest && transition.mutate({ snapshotId: latest.snapshotId, schoolId, nextStatus })

  return (
    <article aria-labelledby={`rep-${kind}-h`} className="flex flex-col gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] p-5">
      <header className="flex items-start gap-3">
        <span className={cn('grid h-10 w-10 flex-none place-items-center rounded-xl text-[rgb(var(--on-tint))]', kind === 'census' ? 'bg-[rgb(var(--tint))]' : 'bg-[rgb(var(--tint))]')} aria-hidden="true">
          <FileSpreadsheet className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={`rep-${kind}-h`} className="text-base font-bold text-[rgb(var(--text-primary))]">{t(`school.students.report.${kind}.title`, { year: yearText })}</h3>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{t(`school.students.report.${kind}.body`)}</p>
        </div>
        {status ? <Pill status={status} t={t} /> : <span className="inline-flex h-6 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2.5 text-xs font-bold text-[rgb(var(--text-secondary))]">{t('school.students.report.status.none')}</span>}
      </header>

      {census && status !== 'submitted' && status !== 'verified' && (
        <div className="flex flex-col gap-2 rounded-xl bg-[rgb(var(--state-warning-bg)/0.6)] px-4 py-3 text-sm text-[rgb(var(--text-primary))]">
          <span>
            <b>{t('school.students.report.before')}</b> {t('school.students.report.pendingOut', { count: census.pending })}{' '}
            {census.tests.length > 0 ? t('school.students.report.testsIn', { count: census.tests.length, names: census.tests.slice(0, 3).map((s) => `${s.firstName} ${s.lastName}`).join(', ') }) : t('school.students.report.noTests')}
          </span>
          {census.tests.length > 0 && (
            <span className="flex flex-wrap items-center gap-3">
              <Link to="/students" search={{ tab: 'enrollments', stage: 'enrolled' } as never} className="font-semibold text-[rgb(var(--tint-ink))] hover:underline">{t('school.students.report.removeTests')}</Link>
              <Checkbox size="sm" checked={countTests} onChange={(e) => setCountTests(e.target.checked)} label={t('school.students.report.countTests', { count: census.tests.length })} />
            </span>
          )}
        </div>
      )}

      {checked && (
        <div role="status" className={cn('rounded-xl px-4 py-3 text-sm', checked.canProceed ? 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]' : 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]')}>
          <b>{checked.canProceed ? t('school.students.report.checkOk', { count: checked.rowCount }) : t('school.students.report.checkBad', { count: checked.errors.length })}</b>
          {checked.warnings.length > 0 && <span> {t('school.students.report.warnings', { count: checked.warnings.length })}</span>}
          {[...checked.errors.map((e) => e.error), ...checked.warnings.map((w) => w.message)].slice(0, 5).map((m, i) => (
            <span key={i} className="mt-1 block text-xs">{m}</span>
          ))}
        </div>
      )}

      {latest && (
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {status === 'generating'
            ? t('school.students.report.making')
            : status === 'failed'
              ? t('school.students.report.failedLine', { error: (latest as ReportingSnapshot).errorSummary ?? '' })
              : t('school.students.report.lastMade', { date: longDate((latest.generatedAt ?? latest.createdAt).slice(0, 10), calendarSystem), count: latest.rowCount ?? 0, status: t(`school.students.report.status.${status}`) })}
        </p>
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {status === 'generated' && <Button variant="outline" onClick={() => mark('submitted')} disabled={transition.isPending}>{t('school.students.report.markSubmitted')}</Button>}
          {status === 'submitted' && <Button variant="outline" onClick={() => mark('verified')} disabled={transition.isPending}>{t('school.students.report.markVerified')}</Button>}
          {hasFile && (
            <Button variant="tonal" onClick={get} disabled={download.isPending}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('school.students.report.download')}
            </Button>
          )}
          <span className="flex-1" />
          {status !== 'generating' && status !== 'verified' && (
            <>
              <Button variant="ghost" onClick={check} disabled={preflight.isPending}>{t('school.students.report.checkFirst')}</Button>
              <Button variant={hasFile ? 'outline' : 'primary'} onClick={make} disabled={blocked || create.isPending}>
                {hasFile && <Repeat className="h-4 w-4" aria-hidden="true" />}
                {hasFile ? t('school.students.report.newVersion') : status === 'failed' ? t('school.students.report.tryAgain') : t('school.students.report.make')}
              </Button>
            </>
          )}
        </div>
      )}
      {hasFile && status !== 'verified' && canEdit && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('school.students.report.newVersionNote')}</p>}
    </article>
  )
}

function EverydayLists({ schoolId, yearStart, calendarSystem, t }: { schoolId: string; yearStart?: string; calendarSystem: string; t: Translate }) {
  const data = useAllStudents(schoolId)
  const [open, setOpen] = useState<'class' | 'contacts' | 'moves' | null>(null)
  const [by, setBy] = useState<'grade' | 'classroom'>('grade')
  // Each classroom's roster is read only for a class list by classroom.
  const { data: currentYear } = useCurrentAcademicYear(schoolId)
  const byClassroom = open === 'class' && by === 'classroom'
  const rooms = useStudentClassrooms(schoolId, currentYear?.yearId ?? null, byClassroom)
  const [from, setFrom] = useState(yearStart ?? data.today)
  const [to, setTo] = useState(data.today)
  useEffect(() => {
    if (yearStart) setFrom(yearStart)
  }, [yearStart])
  const span = daysBetween(from, to)
  const rangeOk = span >= 0 && span < MOVEMENTS_MAX_DAYS
  const moves = useMovements(schoolId, from, to, open === 'moves' && rangeOk)
  const grade = (g: string) => gradeName(g, t)
  const [contacts, setContacts] = useState<{ building: boolean; note: string | null }>({ building: false, note: null })

  const makeClassList = () =>
    downloadCsv(
      classListCsv(data.students, by, rooms.classroomsOf, {
        headers: [t(by === 'grade' ? 'school.students.csv.grade' : 'school.students.report.classroom'), t('school.students.import.col.student'), t('school.students.report.studentId'), t('school.students.import.field.gender'), t('school.students.csv.grade')],
        grade,
        gender: (g) => (g ? t(`school.students.gender.${g}`) : ''),
        none: t('school.students.report.noClassroom'),
      }),
      by === 'grade' ? 'class-lists-by-grade.csv' : 'class-lists-by-classroom.csv',
    )

  const makeContacts = async () => {
    setContacts({ building: true, note: null })
    let directory: Awaited<ReturnType<typeof getEveryGuardian>> | null = null
    try {
      directory = await getEveryGuardian(schoolId)
    } catch {
      directory = null
    }
    const { csv, withoutPhone } = guardianContactsCsv(
      data.students,
      {
        headers: [t('school.students.csv.grade'), t('school.students.import.col.student'), t('school.students.import.col.guardian'), t('school.students.report.relationship'), t('school.students.families.csv.phone'), t('school.students.families.primaryContact'), t('school.students.report.contactRestricted')],
        grade,
        relationship: (r) => t(`school.students.relationship.${r}`),
        primary: t('school.students.report.yes'),
        restricted: t('school.students.report.yes'),
      },
      directoryPhones(directory ?? []),
    )
    downloadCsv(csv, 'guardian-contacts.csv')
    const note = !directory
      ? t('school.students.report.contacts.phonesFailed')
      : directory.some((g) => g.contactMasked)
        ? t('school.students.report.contacts.phonesHidden')
        : withoutPhone > 0
          ? t('school.students.report.contacts.withoutPhone', { count: withoutPhone })
          : null
    setContacts({ building: false, note })
  }

  const makeMoves = () =>
    downloadCsv(
      movementsCsv(moves.items, {
        headers: [t('school.students.report.date'), t('school.students.import.col.student'), t('school.students.csv.grade'), t('school.students.report.movement'), t('school.students.report.how')],
        kind: (k) => t(`school.students.report.moveKind.${k}`),
        grade,
        how: (m) => (m.kind === 'joined' ? t(`school.students.enrollments.joined.${m.how}`) : m.how === 'noshow' ? t('school.students.enrollments.what.noshow') : t(`school.students.enrollments.reason.${m.how}`)),
        date: (d) => longDate(d, calendarSystem),
      }),
      `joined-and-left-${from}-to-${to}.csv`,
    )
  const movesNote = !rangeOk
    ? t('school.students.report.moves.range', { days: MOVEMENTS_MAX_DAYS })
    : moves.error
      ? t(readApiError(moves.error).code === 'MOVEMENTS_STAFF_ONLY' ? 'school.students.report.moves.staffOnly' : 'school.students.report.moves.failed')
      : moves.isLoading || !moves.counts
        ? t('school.students.families.loading')
        : t('school.students.report.moves.count', { joined: moves.counts.entries, left: moves.counts.exits })

  const tiles = [
    { key: 'class' as const, icon: ClipboardList, hue: 'violet' },
    { key: 'contacts' as const, icon: Contact, hue: 'blue' },
    { key: 'moves' as const, icon: Repeat, hue: 'teal' },
  ]
  const HUE: Record<string, [string, string]> = {
    violet: ['bg-[rgb(var(--tint-soft))]', 'bg-[rgb(var(--tint))]'],
    blue: ['bg-[rgb(var(--tint-soft))]', 'bg-[rgb(var(--tint))]'],
    teal: ['bg-[rgb(var(--tint-soft))]', 'bg-[rgb(var(--tint))]'],
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.key} className={cn('flex flex-col gap-2 rounded-2xl p-4', HUE[tile.hue][0])}>
            <span className={cn('grid h-9 w-9 place-items-center rounded-xl text-[rgb(var(--on-tint))]', HUE[tile.hue][1])} aria-hidden="true"><tile.icon className="h-5 w-5" /></span>
            <b className="text-base font-bold text-[rgb(var(--text-primary))]">{t(`school.students.report.${tile.key}.title`)}</b>
            <span className="flex-1 text-sm text-[rgb(var(--text-secondary))]">{t(`school.students.report.${tile.key}.body`)}</span>
            <Button variant="outline" className="self-start" aria-expanded={open === tile.key} onClick={() => setOpen(open === tile.key ? null : tile.key)}>{t(`school.students.report.${tile.key}.action`)}</Button>
          </div>
        ))}
      </div>

      {open === 'class' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3" role="region" aria-label={t('school.students.report.class.title')}>
          <Select value={by} onChange={(v) => v && setBy(v as 'grade' | 'classroom')} aria-label={t('school.students.report.groupBy')} className="w-48" options={[{ value: 'grade', label: t('school.students.report.byGrade') }, { value: 'classroom', label: t('school.students.report.byClassroom') }]} />
          <span className="flex-1 text-sm text-[rgb(var(--text-secondary))]">{t('school.students.report.class.count', { count: data.students.filter((s) => s.status === 'active' || s.status === 'suspended').length })}</span>
          <Button onClick={makeClassList} disabled={data.loading || (byClassroom && rooms.loading)}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('school.students.report.downloadList')}
          </Button>
        </div>
      )}
      {open === 'contacts' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3" role="region" aria-label={t('school.students.report.contacts.title')}>
          <span className="flex flex-1 flex-col text-sm text-[rgb(var(--text-secondary))]" aria-live="polite">
            {t('school.students.report.contacts.note')}
            {contacts.note && <span className="text-xs text-[rgb(var(--text-tertiary))]">{contacts.note}</span>}
          </span>
          <Button onClick={() => void makeContacts()} disabled={data.loading} isLoading={contacts.building}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('school.students.report.downloadList')}
          </Button>
        </div>
      )}
      {open === 'moves' && (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3" role="region" aria-label={t('school.students.report.moves.title')}>
          <DateInput label={t('school.students.report.from')} value={from} onChange={setFrom} calendarSystem={calendarSystem} max={to} today={data.today} />
          <DateInput label={t('school.students.report.to')} value={to} onChange={setTo} calendarSystem={calendarSystem} today={data.today} />
          <span className={cn('flex-1 pb-2 text-sm', rangeOk && !moves.error ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--state-danger-fg))]')} aria-live="polite">
            {movesNote}
          </span>
          <Button onClick={makeMoves} disabled={!rangeOk || moves.isLoading || moves.items.length === 0}>
            <Download className="h-4 w-4" aria-hidden="true" />
            {t('school.students.report.downloadList')}
          </Button>
        </div>
      )}
    </div>
  )
}
