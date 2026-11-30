/** Step 2, Terms and exam weeks: the year's terms and each term's exam window. */
import { useState, useEffect, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { Plus, ListChecks, Sparkles } from 'lucide-react'
import { tenantService } from '@/services/tenant.service'
import type { GradingPeriod } from '@/services/tenant.service'
import { DateInput, Field, InlineAlert, Input, Select } from '@edforge/ui'
import { calendarKeys, useCreateAcademicSession } from '@/hooks/useCalendar'
import { TermActions } from '@/components/settings/academic-setup/TermActions'
import { UnpairedGradingPeriods } from '@/components/settings/academic-setup/UnpairedGradingPeriods'
import { humanize } from '@/lib/role-matrix'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { termColor, type TermColor } from '@/components/calendar'
import { pairsWith, yearName } from './shared'

const TERM_EDGE: Record<TermColor, string> = {
  teal: 'border-l-[rgb(var(--crayon-teal))]',
  blue: 'border-l-[rgb(var(--crayon-blue))]',
  violet: 'border-l-[rgb(var(--crayon-violet))]',
  orange: 'border-l-[rgb(var(--crayon-orange))]',
}

// ============================================================================
// STEP 2: SESSIONS & TERMS
// ============================================================================

export function TermsStep({ schoolId, activeYear, sessions, isNepal, calendarSystem }: {
  schoolId: string
  activeYear: any
  sessions: any[]
  isNepal: boolean
  // Sprint C4 rev-2: explicit calendarSystem of the SCHOOL being edited.
  // Without this, the inline session form fell back to native HTML5 date
  // picker even on PABSON schools because the picker component was a
  // bare `<input type="date">` (always Gregorian, browser-native).
  calendarSystem: string
}) {
  const { t, i18n } = useTranslation('settings')
  const canCreate = usePermission('create', 'scheduling', schoolId)
  const canEdit = usePermission('edit', 'scheduling', schoolId)
  const canDelete = usePermission('delete', 'scheduling', schoolId)
  const [showForm, setShowForm] = useState(sessions.length === 0 && canCreate)
  const [sessionName, setSessionName] = useState('')
  const [termType, setTermType] = useState('')
  const [beginDate, setBeginDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const createSession = useCreateAcademicSession(schoolId)

  // Sprint S2.4 — fetch GradingPeriods for the active year so each session
  // row can render + edit its associated exam window. The data is 1:1 in
  // V1 (every session auto-creates a grading period at backend session-
  // creation time), so the wizard can pair them by academicSessionId.
  const { data: gradingPeriodsData } = useQuery({
    queryKey: ['grading-periods', schoolId, activeYear?.id],
    queryFn: () => tenantService.getGradingPeriods(schoolId, activeYear.id),
    enabled: !!schoolId && !!activeYear?.id,
    staleTime: 30_000,
  })
  const gradingPeriods = Array.isArray(gradingPeriodsData) ? gradingPeriodsData : []
  const unpairedGradingPeriods = gradingPeriods.filter(gp => !sessions.some(s => pairsWith(s, gp)))

  // Sprint S2.10 — PABSON 4-term template pre-fill. Saves operators the
  // tedium of manually creating + naming each of 4 standard quarters.
  // Visible only when the AY exists, no sessions configured yet, and the
  // tenant is PABSON archetype (isNepal). The "Apply template" button
  // bulk-creates 4 quarter-based sessions in one click.
  const [isTemplateApplying, setIsTemplateApplying] = useState(false)
  const pabsonTemplate = useMemo(() => {
    if (!activeYear?.startDate || !activeYear?.endDate) return null
    // Split the AY into 4 equal quarters by calendar date.
    const start = new Date(activeYear.startDate + 'T12:00:00Z')
    const end = new Date(activeYear.endDate + 'T12:00:00Z')
    const totalMs = end.getTime() - start.getTime()
    const quarterMs = totalMs / 4
    const segments: Array<{ name: string; descriptor: string; beginDate: string; endDate: string }> = []
    const labels = [
      { name: 'First Term (Baisakh–Asar)', descriptor: 'first_quarter' },
      { name: 'Second Term (Shrawan–Ashwin)', descriptor: 'second_quarter' },
      { name: 'Third Term (Kartik–Poush)', descriptor: 'third_quarter' },
      { name: 'Fourth Term (Magh–Chaitra)', descriptor: 'fourth_quarter' },
    ]
    for (let i = 0; i < 4; i++) {
      const segStart = new Date(start.getTime() + i * quarterMs)
      const segEndRaw = new Date(start.getTime() + (i + 1) * quarterMs)
      // Last term ends exactly on AY endDate; intermediate terms end the
      // day BEFORE the next term begins (no overlap, no gap).
      const segEnd = i === 3 ? end : new Date(segEndRaw.getTime() - 24 * 60 * 60 * 1000)
      segments.push({
        name: labels[i].name,
        descriptor: labels[i].descriptor,
        beginDate: segStart.toISOString().split('T')[0],
        endDate: segEnd.toISOString().split('T')[0],
      })
    }
    return segments
  }, [activeYear?.startDate, activeYear?.endDate])

  const showPabsonTemplate = isNepal && sessions.length === 0 && pabsonTemplate

  const handleApplyTemplate = async () => {
    if (!pabsonTemplate || !activeYear?.id || isTemplateApplying) return
    setIsTemplateApplying(true)
    setFormError(null)
    try {
      for (const seg of pabsonTemplate) {
        await new Promise<void>((resolve, reject) => {
          createSession.mutate(
            {
              sessionName: seg.name,
              termDescriptor: seg.descriptor as any,
              beginDate: seg.beginDate,
              endDate: seg.endDate,
              academicYearId: activeYear.id,
            },
            {
              onSuccess: () => resolve(),
              onError: (e: any) => reject(e),
            },
          )
        })
      }
      toast.success(t('academicSetup.sessions.templateApplied'))
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || t('academicSetup.sessions.templateApplyFailed')
      setFormError(msg)
      toast.error(t('academicSetup.sessions.templateApplyStopped', { message: msg }))
    } finally {
      setIsTemplateApplying(false)
    }
  }

  const handleCreate = () => {
    if (!sessionName || !termType || !beginDate || !endDate || !activeYear?.id) return
    setFormError(null)
    createSession.mutate(
      {
        sessionName,
        termDescriptor: termType as any,
        beginDate,
        endDate,
        academicYearId: activeYear.id,
      },
      {
        onSuccess: () => {
          setSessionName('')
          setTermType('')
          setBeginDate('')
          setEndDate('')
          setShowForm(false)
          setFormError(null)
        },
        onError: (error: any) => {
          const msg = error?.response?.data?.message || error?.message || t('academicSetup.sessions.createFailed')
          setFormError(msg)
        },
      }
    )
  }

  const prefillNepalSemester = (semester: 'first' | 'second') => {
    if (semester === 'first') {
      setSessionName('First Semester')
      setTermType('fall_semester')
      // Approximate: Baishakh–Ashwin (Apr–Oct)
      if (activeYear?.startDate) setBeginDate(activeYear.startDate.split('T')[0])
    } else {
      setSessionName('Second Semester')
      setTermType('spring_semester')
      // Approximate: Kartik–Chaitra (Oct–Mar)
      if (activeYear?.endDate) setEndDate(activeYear.endDate.split('T')[0])
    }
    setShowForm(true)
  }

  const yearLabel = yearName(activeYear, calendarSystem) || t('schoolCalendar.academicYearFallback')
  const termOrder = [...sessions]
    .sort((a: any, b: any) => String(a.beginDate ?? '').localeCompare(String(b.beginDate ?? '')))
    .map((s: any) => s.academicSessionId)

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('schoolYearPage.steps.terms')}</h2>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
            {t('academicSetup.sessions.descriptionPrefix')} <strong className="text-[rgb(var(--tint-ink))]">{yearLabel}</strong>
          </p>
        </div>
        {canCreate && (
          <button
            onClick={() => setShowForm(true)}
            className="phone:min-h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1.5 hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" /> {t('academicSetup.actions.addSession')}
          </button>
        )}
      </div>

      <InlineAlert variant="info" className="mb-3">{t('academicSetup.sessions.hint')}</InlineAlert>

      {/* Sprint S2.10 — PABSON 4-term template pre-fill.
          Shown only when (a) school is on PABSON archetype (isNepal) and
          (b) no sessions have been created yet. Saves operators the
          tedium of manually creating + naming each of the 4 standard
          PABSON quarters. */}
      {showPabsonTemplate && (
        <div className="bg-[rgb(var(--tint-soft)/0.5)] border border-[rgb(var(--tint)/0.25)] rounded-xl p-3.5 mb-3">
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div>
              <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-0.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {t('academicSetup.sessions.pabsonTemplate.title')}
              </h3>
              <p className="text-2xs text-[rgb(var(--text-tertiary))] leading-relaxed">
                {t('academicSetup.sessions.pabsonTemplate.description')}
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyTemplate}
              disabled={isTemplateApplying}
              className="phone:min-h-11 flex-shrink-0 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              {isTemplateApplying ? t('academicSetup.actions.applying') : t('academicSetup.actions.applyTemplate')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {pabsonTemplate.map((seg, i) => (
              <div
                key={i}
                className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.15)] rounded-md px-2.5 py-1.5"
              >
                <div className="font-medium text-[rgb(var(--text-secondary))]">{seg.name}</div>
                <div className="text-2xs text-[rgb(var(--text-tertiary))] mt-0.5">
                  {formatSchoolDateRange(seg.beginDate, seg.endDate, 'medium', { calendar: calendarSystem, language: i18n.language })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sessions card */}
      <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[rgb(var(--border-primary)/0.2)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-[rgba(55,138,221,0.1)] flex items-center justify-center text-[rgb(var(--text-secondary))]">
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('academicSetup.sessions.cardTitle', { year: yearLabel })}</h3>
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.sessions.configuredCount', { count: sessions.length })}</p>
            </div>
          </div>
        </div>

        {/* Inline create form */}
        {showForm && (
          <div className="mx-4 my-3 bg-[rgba(55,138,221,0.03)] border border-[rgba(55,138,221,0.1)] rounded-lg p-3.5">
            <h4 className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-2.5">{t('academicSetup.sessions.newSession')}</h4>
            <div className="grid grid-cols-2 phone:grid-cols-1 gap-2.5 mb-2.5">
              <Field label={t('academicSetup.fields.sessionName')} required density="compact">
                <Input value={sessionName} onChange={e => setSessionName(e.target.value)} placeholder={t('academicSetup.sessions.sessionNamePlaceholder')} />
              </Field>
              <Select
                label={t('academicSetup.fields.termDescriptor')}
                required
                density="compact"
                value={termType}
                onChange={v => setTermType(v ?? '')}
                placeholder={t('academicSetup.sessions.termDescriptorPlaceholder')}
                options={[
                  { value: 'fall_semester', label: t('academicSetup.termDescriptors.fall_semester') },
                  { value: 'spring_semester', label: t('academicSetup.termDescriptors.spring_semester') },
                  { value: 'year_round', label: t('academicSetup.termDescriptors.year_round') },
                  { value: 'summer', label: t('academicSetup.termDescriptors.summer') },
                  { value: 'first_quarter', label: t('academicSetup.termDescriptors.first_quarter') },
                  { value: 'second_quarter', label: t('academicSetup.termDescriptors.second_quarter') },
                  { value: 'third_quarter', label: t('academicSetup.termDescriptors.third_quarter') },
                  { value: 'fourth_quarter', label: t('academicSetup.termDescriptors.fourth_quarter') },
                ]}
              />
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('academicSetup.fields.beginDate')} <span className="text-[rgb(var(--state-danger-fg))]">*</span></label>
                <DateInput
                  value={beginDate}
                  onChange={(iso) => { setBeginDate(iso); setFormError(null) }}
                  calendarSystem={calendarSystem}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('academicSetup.fields.endDate')} <span className="text-[rgb(var(--state-danger-fg))]">*</span></label>
                <DateInput
                  value={endDate}
                  onChange={(iso) => { setEndDate(iso); setFormError(null) }}
                  calendarSystem={calendarSystem}
                />
              </div>
            </div>
            {formError && (
              <div className="text-xs text-[rgb(var(--state-danger-fg))] bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border)/0.35)] rounded-lg px-3 py-2 mb-1">
                {formError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => { setShowForm(false); setFormError(null) }} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">{t('common.cancel')}</button>
              <button onClick={handleCreate} disabled={createSession.isPending} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50">{createSession.isPending ? t('academicSetup.actions.creating') : t('academicSetup.actions.createSession')}</button>
            </div>
          </div>
        )}

        {/* Session list or empty state */}
        {sessions.length > 0 ? (
          <div className="px-4 py-3 space-y-2">
            {/*
              Sprint S2.4 — Each session row now exposes an inline "Set exam
              window" affordance. The session is paired with its auto-created
              GradingPeriod (1:1 in V1) so the operator can configure exam
              dates without leaving the wizard. See SessionRowWithExamForm
              below for the pairing logic + form UX.
            */}
            {sessions.map((session: any) => (
              // One crayon per term, in date order, as on the year strip; the term's name says which.
              <div
                key={session.academicSessionId}
                data-term-color={termColor(termOrder.indexOf(session.academicSessionId))}
                className={`border-l-4 rounded-lg pl-1 ${TERM_EDGE[termColor(termOrder.indexOf(session.academicSessionId))]}`}
              >
                <SessionRowWithExamForm
                  session={session}
                  schoolId={schoolId}
                  yearId={activeYear?.id}
                  gradingPeriods={gradingPeriods}
                  calendarSystem={calendarSystem}
                  canEdit={canEdit}
                  canDelete={canDelete}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="p-6 text-center">
            <ListChecks className="w-6 h-6 mx-auto opacity-40 mb-2 text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[rgb(var(--text-secondary))] mb-1">{t('academicSetup.sessions.emptyTitle')}</h3>
            <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-72 mx-auto leading-relaxed">
              {t('academicSetup.sessions.emptyDescription')}
            </p>
          </div>
        )}
      </div>

      {activeYear?.id && (
        <UnpairedGradingPeriods
          schoolId={schoolId}
          yearId={activeYear.id}
          periods={unpairedGradingPeriods}
          calendarSystem={calendarSystem}
          canRemove={canEdit}
        />
      )}

      {/* Nepal suggestions panel */}
      {isNepal && sessions.length === 0 && (
        <div className="mt-2 bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg p-3">
          <p className="text-xs font-semibold text-[rgb(var(--text-tertiary))] mb-2">{t('academicSetup.sessions.nepalSuggestionsTitle')}</p>
          <div className="space-y-1.5">
            {[
              { label: t('academicSetup.sessions.firstSemester'), detail: t('academicSetup.sessions.firstSemesterDetail'), type: 'first' as const },
              { label: t('academicSetup.sessions.secondSemester'), detail: t('academicSetup.sessions.secondSemesterDetail'), type: 'second' as const },
            ].map(s => (
              <div key={s.type} className="flex items-center justify-between px-3 py-2 bg-[rgba(55,138,221,0.04)] border border-[rgba(55,138,221,0.1)] rounded-lg">
                <div>
                  <span className="text-xs font-medium text-[rgb(var(--text-primary))]">{s.label}</span>
                  <span className="text-xs text-[rgb(var(--text-tertiary))] ml-2">{s.detail}</span>
                </div>
                <button onClick={() => prefillNepalSemester(s.type)} className="phone:min-h-11 px-2.5 py-1 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
                  + {t('academicSetup.actions.use')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================================
// SESSION ROW WITH INLINE EXAM-WINDOW EDIT FORM (Sprint S2.4)
// ============================================================================

/**
 * One row per session inside the Sessions wizard step. Renders the session
 * summary + an inline edit form for the associated GradingPeriod's
 * `examStartDate` / `examEndDate`.
 *
 * Why this lives here (vs a dedicated Term form): V1's session → grading
 * period mapping is 1:1 (every Session auto-creates a GradingPeriod with
 * `academicSessionId` back-reference). Editing the exam window inline on
 * the session row matches the operator's mental model — they think in
 * terms of "Semester 1's exams" not "Grading Period uuid-xxx's exams".
 *
 * Sprint S2.1 — when the server returns `warnings: [{ code, date, holidayName }]`
 * (exam window overlaps a holiday), render a non-blocking advisory banner
 * after a successful save. Operator can choose to keep or change.
 */
function SessionRowWithExamForm({
  session,
  schoolId,
  yearId,
  gradingPeriods,
  calendarSystem,
  canEdit,
  canDelete,
}: {
  session: any
  schoolId: string
  yearId: string | undefined
  gradingPeriods: GradingPeriod[]
  calendarSystem: string
  canEdit: boolean
  canDelete: boolean
}) {
  const { t, i18n } = useTranslation('settings')
  // Pair the session to its grading period. V1 has 1:1 mapping; prefer
  // back-reference from grading-period → session; fall back to forward
  // reference on the session row if present.
  const associatedGp = useMemo(
    () => gradingPeriods.find(gp => pairsWith(session, gp)) ?? null,
    [session, gradingPeriods],
  )

  const [isEditing, setIsEditing] = useState(false)
  const [examStart, setExamStart] = useState<string>(associatedGp?.examStartDate ?? '')
  const [examEnd, setExamEnd] = useState<string>(associatedGp?.examEndDate ?? '')
  const [warnings, setWarnings] = useState<Array<{ code: string; date: string; holidayName: string }>>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const queryClient = useQueryClient()
  const updateGp = useMutation({
    mutationFn: () => {
      if (!yearId || !associatedGp?.id) {
        return Promise.reject(new Error('Missing yearId or gradingPeriodId'))
      }
      return tenantService.updateGradingPeriod(schoolId, yearId, associatedGp.id, {
        examStartDate: examStart || undefined,
        examEndDate: examEnd || undefined,
      })
    },
    onSuccess: (result: any) => {
      // Refresh grading periods so the row re-renders with the new dates.
      queryClient.invalidateQueries({ queryKey: ['grading-periods', schoolId, yearId] })
      // Refresh calendar dates so the auto-synced exam_window rows show up
      // immediately on the wizard's inline grid + the SchoolFullCalendar.
      queryClient.invalidateQueries({ queryKey: calendarKeys.dates(schoolId) })
      setErrorMessage(null)
      setWarnings(result.warnings ?? [])
      // Close the form on save success; the operator can re-open to edit
      // again. Leave warnings visible on the row even after close.
      setIsEditing(false)
      if (!result.warnings || result.warnings.length === 0) {
        toast.success(t('academicSetup.examWindow.saved'))
      } else {
        toast.warning(t('academicSetup.examWindow.savedWithWarnings', { count: result.warnings.length }))
      }
    },
    onError: (err: any) => {
      const apiBody = err?.response?.data
      // Sent as `errorCode` by the academic-years service today; `code` is the contract.
      const errorCode = apiBody?.code ?? apiBody?.errorCode
      if (errorCode === 'EXAM_DATES_OUT_OF_TERM_RANGE') {
        setErrorMessage(
          `Exam dates must be inside the session range (${session.beginDate} – ${session.endDate}).`,
        )
      } else {
        setErrorMessage(
          apiBody?.message ?? err?.message ?? t('academicSetup.examWindow.saveFailed'),
        )
      }
    },
  })

  // Sync local state when grading period data refreshes
  useEffect(() => {
    setExamStart(associatedGp?.examStartDate ?? '')
    setExamEnd(associatedGp?.examEndDate ?? '')
  }, [associatedGp?.examStartDate, associatedGp?.examEndDate])

  const hasExamDates = !!(associatedGp?.examStartDate && associatedGp?.examEndDate)
  const dateOptions = { calendar: calendarSystem, language: i18n.language }
  const formatRange = (s?: string, e?: string) =>
    s && e ? formatSchoolDateRange(s, e, 'monthDay', dateOptions) : t('academicSetup.examWindow.notSet')
  const termCode = session.termDescriptor || session.termType

  return (
    <div className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg overflow-hidden">
      {/* Session summary row */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="w-2 h-2 rounded-full bg-[rgb(var(--tint))]" />
          <span className="text-xs font-medium text-[rgb(var(--text-primary))]">
            {session.sessionName || session.name}
          </span>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">
            {session.beginDate && session.endDate ? formatSchoolDateRange(session.beginDate, session.endDate, 'medium', dateOptions) : ''}
          </span>
          {hasExamDates && (
            <span
              className="text-xs font-medium px-1.5 py-0.5 rounded border bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] border-[rgba(249,115,22,0.2)]"
              title={t('academicSetup.examWindow.tooltip')}
            >
              {t('academicSetup.examWindow.summary', { range: formatRange(associatedGp.examStartDate, associatedGp.examEndDate) })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs px-1.5 py-px rounded border border-[rgb(var(--border-primary)/0.2)] bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]">
            {termCode
              ? t(`academicSetup.termDescriptors.${termCode}`, { defaultValue: humanize(termCode) })
              : t('academicSetup.sessions.sessionFallback')}
          </span>
          {yearId && (
            <TermActions
              schoolId={schoolId}
              yearId={yearId}
              session={session}
              gradingPeriod={associatedGp}
              calendarSystem={calendarSystem}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          )}
          {associatedGp && canEdit && (
            <button
              type="button"
              onClick={() => {
                setIsEditing(p => !p)
                setErrorMessage(null)
              }}
              className="text-xs font-medium text-[rgb(var(--tint-ink))] hover:underline"
            >
              {isEditing ? t('common.close') : hasExamDates ? t('academicSetup.examWindow.edit') : t('academicSetup.examWindow.set')}
            </button>
          )}
        </div>
      </div>

      {/* Inline edit form */}
      {isEditing && associatedGp && (
        <div className="px-3 py-3 border-t border-[rgba(55,138,221,0.12)] bg-[rgba(55,138,221,0.03)]">
          <p className="text-xs text-[rgb(var(--text-tertiary))] mb-2">
            {t('academicSetup.examWindow.rangeHelp', { start: session.beginDate, end: session.endDate })}
          </p>
          <div className="grid grid-cols-2 phone:grid-cols-1 gap-2.5 mb-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('academicSetup.examWindow.startDate')}
              </label>
              <DateInput
                value={examStart}
                onChange={(iso) => {
                  setExamStart(iso)
                  setErrorMessage(null)
                }}
                calendarSystem={calendarSystem}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[rgb(var(--text-tertiary))]">
                {t('academicSetup.examWindow.endDate')}
              </label>
              <DateInput
                value={examEnd}
                onChange={(iso) => {
                  setExamEnd(iso)
                  setErrorMessage(null)
                }}
                calendarSystem={calendarSystem}
              />
            </div>
          </div>
          {errorMessage && (
            <div className="text-xs text-[rgb(var(--state-danger-fg))] bg-[rgb(var(--state-danger-bg))] border border-[rgb(var(--state-danger-border)/0.35)] rounded-lg px-3 py-2 mb-2">
              {errorMessage}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsEditing(false)
                setErrorMessage(null)
                setExamStart(associatedGp?.examStartDate ?? '')
                setExamEnd(associatedGp?.examEndDate ?? '')
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={() => updateGp.mutate()}
              disabled={updateGp.isPending || !examStart || !examEnd}
              className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
            >
              {updateGp.isPending ? t('academicSetup.actions.saving') : t('academicSetup.examWindow.saveDates')}
            </button>
          </div>
        </div>
      )}

      {/* Holiday-overlap warnings (S2.1 consumer) */}
      {warnings.length > 0 && !isEditing && (
        <div className="px-3 py-2.5 border-t border-[rgb(var(--state-warning-border)/0.35)] bg-[rgb(var(--state-warning-bg))]">
          <p className="text-xs font-medium text-[rgb(var(--state-warning-fg))] mb-1 flex items-center gap-1.5">
            <span aria-hidden>⚠</span>
            {t('academicSetup.examWindow.warningTitle', { count: warnings.length })}
          </p>
          <ul className="text-2xs text-[rgb(var(--text-secondary))] space-y-0.5 ml-4 list-disc">
            {warnings.map(w => (
              <li key={w.date}>
                <strong>{new Date(w.date + 'T12:00:00').toLocaleDateString(i18n.language === 'ne' ? 'ne-NP' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</strong>{' '}
                — {w.holidayName}
              </li>
            ))}
          </ul>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-1.5">
            {t('academicSetup.examWindow.warningDescription')}
          </p>
        </div>
      )}
    </div>
  )
}
