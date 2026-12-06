/**
 * RosterWorkspace — the Roster PDF page (?tab=people&mode=roster): a class
 * list on the school's letterhead, with a live preview of the first page.
 * The server renders the file (GET /sections/{id}/roster.pdf) from the same
 * letterhead and date format as Finance's invoices; download uses the shared
 * PdfAction, as Finance does. Phone numbers are never printed.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ChevronLeft, Info } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Checkbox, PdfAction, RadioGroup, Select } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useDownloadRosterPdf, useSectionRoster } from '../../../hooks/useSections'
import { useAcademicYears, useSchoolProfile } from '../../../hooks/useSchool'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { classroomTitle } from '../../../lib/classroom-title'
import { rosterPdfError } from '../../../lib/roster-errors'
import { rosterFileName, rosterRows, type RosterOrder } from '../../../lib/roster'
import { adDate, longDate } from '../../../lib/school-date'
import { gradeLabel } from './PeopleViews'
import { formatSchoolDate, schoolToday } from '@edforge/date-utils'

const ROWS_PER_PAGE = 28
const ORDERS: RosterOrder[] = ['name', 'studentId', 'grade']

// The preview stands for printed paper, which is white whatever the app's theme.
const PAPER = /* allow-hardcoded-color: printed paper preview, white in both themes */ 'bg-white text-neutral-900'
const PAPER_MUTED = /* allow-hardcoded-color: printed paper preview */ 'text-neutral-600'
const PAPER_RULE = /* allow-hardcoded-color: printed paper preview */ 'border-neutral-300'
const PAPER_TILE = /* allow-hardcoded-color: printed paper preview */ 'bg-neutral-900 text-white'

export function RosterWorkspace({
  section,
  schoolId,
  selectedIds,
  onDone,
}: {
  section: SectionResponseDto
  schoolId: string
  /** Students picked with Select on the People tab. */
  selectedIds: readonly string[]
  onDone: () => void
}) {
  const { t } = useAcademicsI18n()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const regional = getSchoolContext().resolvedSettings
  const calendar = regional?.calendarSystem ?? 'gregorian'
  const isBs = calendar === 'bikram_sambat'
  const today = schoolToday(regional?.timezone)
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: !!schoolId })
  const profile = useSchoolProfile(schoolId)
  const years = useAcademicYears(schoolId)
  const yearLabel = useYearLabel()

  const [showId, setShowId] = useState(true)
  const [showGrade, setShowGrade] = useState(true)
  const [who, setWho] = useState<'all' | 'selected'>(selectedIds.length > 0 ? 'selected' : 'all')
  const [order, setOrder] = useState<RosterOrder>('name')

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const students = useMemo(() => roster.data?.students ?? [], [roster.data])
  const selected = useMemo(() => new Set(selectedIds), [selectedIds])
  const rows = useMemo(
    () => rosterRows(students, { only: who === 'selected' ? selected : null, order }),
    [students, who, selected, order],
  )
  const title = classroomTitle(section)
  const school = profile.data?.name ?? ''
  const initials = school.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]).join('').toUpperCase()
  const download = useDownloadRosterPdf()
  const yearName = yearLabel(years.data?.find((y) => y.yearId === section.academicYearId))
  const fileDay = isBs ? formatSchoolDate(today, 'numeric', { calendar }) : today
  const fileName = rosterFileName(title, fileDay)
  const pages = Math.max(1, Math.ceil(rows.length / ROWS_PER_PAGE))
  const firstPage = rows.slice(0, ROWS_PER_PAGE)
  const meta = [
    section.sectionNumber,
    section.courseName ? `${section.courseName}${section.courseCode ? ` (${section.courseCode})` : ''}` : '',
    yearName ? t('classrooms.people.roster.yearLine', { year: yearName }) : '',
    section.primaryTeacherName ? t('classrooms.people.roster.teacherLine', { name: section.primaryTeacherName }) : '',
    t('classrooms.people.roster.studentsLine', { count: rows.length }),
  ].filter(Boolean)

  const downloadPdf = () =>
    download.mutate(
      {
        sectionId: section.sectionId,
        schoolId,
        fileName,
        query: {
          include: [...(showId ? (['studentId'] as const) : []), ...(showGrade ? (['grade'] as const) : [])],
          order,
          students: who === 'selected' ? rows.map((r) => r.studentId) : undefined,
          printedOn: today,
        },
      },
      { onError: (err) => toast.error(rosterPdfError(err, t)) },
    )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onDone}
          className="inline-flex w-fit items-center gap-1 rounded-md text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.people.add.back')}
        </button>
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-[rgb(var(--text-primary))] !outline-none">
          {t('classrooms.people.roster.title')}
        </h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {t('classrooms.people.roster.subtitle', { classroom: [title, section.courseName].filter(Boolean).join(' · ') })}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.people.roster.columns')}</legend>
            <Checkbox checked={showId} onChange={() => setShowId((v) => !v)} label={t('classrooms.people.roster.colStudentId')} />
            <Checkbox checked={showGrade} onChange={() => setShowGrade((v) => !v)} label={t('classrooms.people.roster.colGrade')} />
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.people.roster.students')}</legend>
            <RadioGroup
              name="roster-who"
              variant="card"
              value={who}
              onChange={(v) => setWho(v as 'all' | 'selected')}
              options={[
                { value: 'all', label: t('classrooms.people.roster.all', { count: students.length }), description: t('classrooms.people.roster.allHelp') },
                {
                  value: 'selected',
                  label: t('classrooms.people.roster.selected', { count: selectedIds.length }),
                  description: t('classrooms.people.roster.selectedHelp'),
                  disabled: selectedIds.length === 0,
                },
              ]}
            />
          </fieldset>

          <Select
            label={t('classrooms.people.roster.order')}
            optionalText={null}
            value={order}
            onChange={(v) => v && setOrder(v as RosterOrder)}
            options={ORDERS.map((o) => ({ value: o, label: t(`classrooms.people.roster.orders.${o}`) }))}
          />

          <div className="flex flex-col gap-2">
            <PdfAction
              label={t('classrooms.people.roster.download')}
              pendingLabel={t('classrooms.people.roster.preparing')}
              pending={download.isPending}
              failed={download.isError}
              onClick={downloadPdf}
              disabled={rows.length === 0}
              disabledReason={rows.length === 0 ? t('classrooms.people.roster.nobody') : undefined}
              className="w-fit"
            />
            <span className="break-all font-mono text-xs text-[rgb(var(--text-tertiary))]">{fileName}</span>
          </div>

          <p className="flex items-start gap-2.5 rounded-lg bg-[rgb(var(--state-info-bg))] px-3.5 py-3 text-sm text-[rgb(var(--state-info-fg))]">
            <Info className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
            {t('classrooms.people.roster.sameAsFinance')}
          </p>
        </div>

        <div className="flex justify-center rounded-2xl bg-[rgb(var(--background-tertiary))] p-6">
          <div role="img" aria-label={t('classrooms.people.roster.previewAria')} className={`flex w-full max-w-xl flex-col gap-4 rounded-sm p-8 text-xs shadow-lg ${PAPER}`}>
            <div className={`flex items-start gap-3 border-b pb-3 ${PAPER_RULE}`}>
              <span className={`grid h-10 w-10 flex-none place-items-center rounded-md text-sm font-bold ${PAPER_TILE}`}>{initials || '·'}</span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-bold">{school || '—'}</p>
                <p className={PAPER_MUTED}>
                  {[profile.data?.schoolCode && t('classrooms.people.roster.schoolCode', { code: profile.data.schoolCode }), profile.data?.emisSchoolCode && t('classrooms.people.roster.emisCode', { code: profile.data.emisSchoolCode })]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className={`text-right ${PAPER_MUTED}`}>
                {t('classrooms.people.roster.printed', { date: isBs ? longDate(today, calendar) : adDate(today) })}
                {isBs && <span className="block">{adDate(today)}</span>}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold">{t('classrooms.people.roster.listTitle', { name: title })}</p>
              <p className={PAPER_MUTED}>{meta.join(' · ')}</p>
            </div>

            {rows.length === 0 ? (
              <p className={PAPER_MUTED}>{t('classrooms.people.roster.nobody')}</p>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className={`border-b ${PAPER_RULE}`}>
                    <th className="w-8 py-1.5 font-semibold">{t('classrooms.people.roster.no')}</th>
                    <th className="py-1.5 font-semibold">{t('classrooms.people.roster.student')}</th>
                    {showId && <th className="py-1.5 font-semibold">{t('classrooms.people.roster.colStudentId')}</th>}
                    {showGrade && <th className="py-1.5 font-semibold">{t('classrooms.people.roster.colGrade')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {firstPage.map((r, i) => (
                    <tr key={r.studentId} className={`border-b ${PAPER_RULE}`}>
                      <td className="py-1.5 tabular-nums">{i + 1}</td>
                      <td className="py-1.5 font-semibold">{r.name}</td>
                      {showId && <td className="py-1.5 font-mono">{r.number}</td>}
                      {showGrade && <td className="py-1.5">{gradeLabel(r.grade, t)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {rows.length > ROWS_PER_PAGE && <p className={PAPER_MUTED}>{t('classrooms.people.roster.moreRows', { count: rows.length - ROWS_PER_PAGE })}</p>}

            <div className="mt-4 flex justify-end">
              <span className={`w-48 border-t pt-1 text-center ${PAPER_RULE} ${PAPER_MUTED}`}>{t('classrooms.people.roster.signature')}</span>
            </div>
            <div className={`flex justify-between border-t pt-2 ${PAPER_RULE} ${PAPER_MUTED}`}>
              <span>{t('classrooms.people.roster.footer', { school: school || '—' })}</span>
              <span>{t('classrooms.people.roster.page', { page: 1, pages })}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
