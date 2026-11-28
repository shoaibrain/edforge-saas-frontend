/**
 * The school year's data and writes, moved as they were from the old
 * AcademicSetupTab's main component: the years (with the open/current/drift
 * reading), the year mutations, the terms, the calendar counts and the bell
 * schedules, and each step's done state.
 */
import { retrySingleHolder, singleHolderMessageKey } from '@edforge/api-client'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import type { School } from '@edforge/types'
import type { UpdateAcademicYearDto } from '@aibrains/shared-types'
import { tenantService } from '@/services/tenant.service'
import { useAcademicSessions, useCalendarStats } from '@/hooks/useCalendar'
import { useBellSchedules } from '@/hooks/useBellSchedules'
import { useLocaleDefaults } from '@/hooks/useLocaleDefaults'
import { getPeriodCount, yearName, type CreateAcademicYearWithTerms } from './shared'

export type StepId = 'dates' | 'terms' | 'holidays' | 'day'
export const STEP_IDS: readonly StepId[] = ['dates', 'terms', 'holidays', 'day']

export interface YearStep {
  id: StepId
  completed: boolean
}

export function useYearSetup(schoolId: string, school: School | undefined, pickedYearId: string | null) {
  const { t } = useTranslation('settings')
  const localeDefaults = useLocaleDefaults()
  const queryClient = useQueryClient()

  // Sprint C4 rev-2: bind picker calendar to the SCHOOL being edited, not
  // the user's active-school workspace context. The school-detail page
  // loads `school` via tenantService.getSchool(schoolId) and passes it in;
  // localeDefaults is the fallback for any caller that doesn't pass a
  // school (none in-tree today; defensive).
  const schoolCalendarSystem =
    (school as { calendarSystem?: string } | undefined)?.calendarSystem ||
    localeDefaults.calendarSystem

  // Academic year modal state
  const [isCreateYearOpen, setIsCreateYearOpen] = useState(false)
  const [yearToEdit, setYearToEdit] = useState<any>(null)
  const [yearToActivate, setYearToActivate] = useState<any>(null)

  // A year change can move the set-up checklist, the profile tab's locks and, for
  // the first year, the workspace lock; all of them read from these.
  const invalidateYears = () => {
    void queryClient.invalidateQueries({ queryKey: ['academicYears', schoolId] })
    void queryClient.invalidateQueries({ queryKey: ['activationRequirements', schoolId] })
    void queryClient.invalidateQueries({ queryKey: ['workspaceSettings'] })
    void queryClient.invalidateQueries({ queryKey: ['currentAcademicYear', schoolId] })
  }

  // Fetch academic years
  const { data: academicYears = [], isLoading: yearsLoading } = useQuery({
    queryKey: ['academicYears', schoolId],
    queryFn: () => tenantService.getAcademicYears(schoolId),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  })

  const years = Array.isArray(academicYears) ? academicYears : (academicYears as any)?.data ?? []
  // `activeYear` is the year we *operate* on (sessions, calendar, bell schedule
  // anchor here). `currentYear` is the one designated for downstream reads
  // (`/academic-years/current`, dashboards, attendance). They CAN diverge —
  // when they do, `driftedActiveYear` carries the year that has `status='active'`
  // without the `isCurrent` flag set, so the UI can surface the recovery path.
  // The page's year switcher can pick another year; otherwise the open one,
  // else the first (the old tab's rule).
  const activeYear = years.find((y: any) => (y.yearId || y.id) === pickedYearId) || years.find((y: any) => y.status === 'active') || years[0]
  const activeYearId = activeYear?.yearId || activeYear?.id || ''
  const currentYear = years.find((y: any) => y.isCurrent === true)
  const driftedActiveYear = years.find(
    (y: any) => y.status === 'active' && y.isCurrent !== true,
  )

  // Academic year mutations
  const createYearMutation = useMutation({
    mutationFn: async (data: CreateAcademicYearWithTerms) => {
      const { generatedTerms, schoolId: _sid, ...yearData } = data
      const createdYear = await tenantService.createAcademicYear(schoolId, yearData)
      if (generatedTerms?.length && (createdYear as any).id) {
        try {
          await tenantService.createGradingPeriods(schoolId, (createdYear as any).id, generatedTerms)
        } catch { /* year was created, grading periods are optional */ }
      }
      return createdYear
    },
    onSuccess: () => {
      invalidateYears()
      setIsCreateYearOpen(false)
    },
    onError: () => { /* handled in modal */ },
  })

  const updateYearMutation = useMutation({
    mutationFn: ({ yearId, data }: { yearId: string; data: UpdateAcademicYearDto }) =>
      tenantService.updateAcademicYear(schoolId, yearId, data),
    onSuccess: () => {
      invalidateYears()
      setYearToEdit(null)
    },
  })

  const activateYearMutation = useMutation({
    mutationFn: (yearId: string) =>
      tenantService.updateAcademicYearStatus(schoolId, yearId, { status: 'active' }),
    onSuccess: () => {
      invalidateYears()
      setYearToActivate(null)
    },
  })

  // Set-as-Current mutation. Flips `isCurrent=true` on the target year and
  // clears it on any other AY for the school (backend enforces the
  // single-current invariant). Invalidates both the local list AND the
  // academics MFE's `['school', 'current-year', schoolId]` cache so the
  // attendance / grades / report-card tabs re-resolve in the same tick.
  const setCurrentYearMutation = useMutation({
    mutationFn: (yearId: string) =>
      retrySingleHolder(() => tenantService.setCurrentAcademicYear(schoolId, yearId)),
    onSuccess: () => {
      invalidateYears()
      queryClient.invalidateQueries({ queryKey: ['school', 'current-year', schoolId] })
      toast.success(t('academicSetup.toasts.currentSet'))
    },
    // React Query's onError receives whatever was thrown — could be an
    // axios error, a fetch TypeError, a plain object, a string, undefined.
    // The `Error` type annotation is convenience, not a runtime guarantee.
    // Defensively coerce to a string so the toast never renders "undefined".
    onError: (err: unknown) => {
      const holderKey = singleHolderMessageKey(err)
      if (holderKey) {
        toast.error(t(`common:${holderKey}`))
        return
      }
      const fallback = t('academicSetup.toasts.currentSetFailed')
      const msg =
        err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
          ? (err as { message: string }).message
          : typeof err === 'string'
            ? err
            : fallback
      toast.error(msg || fallback)
    },
  })

  // Fetch sessions for active year
  const { data: sessionsData, isLoading: sessionsLoading } = useAcademicSessions(schoolId, activeYearId, !!activeYearId)
  const sessions = (sessionsData as any)?.items || (sessionsData as any)?.data || (Array.isArray(sessionsData) ? sessionsData : [])

  // Fetch calendar stats
  const { data: calendarStats, isLoading: statsLoading } = useCalendarStats(schoolId, activeYearId, !!activeYearId)

  // Fetch bell schedules
  const { data: bellSchedulesData, isLoading: bellLoading } = useBellSchedules(schoolId)
  const bellSchedules = (bellSchedulesData as any)?.items || (bellSchedulesData as any)?.data || (Array.isArray(bellSchedulesData) ? bellSchedulesData : [])

  // Wizard step completion
  // C.5 follow-up — the bell-schedule step mirrors the backend C.4 activation
  // predicate exactly (default + multi-period, with active schools
  // grandfathered) so this in-tab checkmark can't disagree with the
  // school-detail activation gate. A loose `length > 0` here showed ✓ while
  // the gate refused activation on a placeholder default — the contradiction
  // the C.5 chip surfaced but didn't resolve.
  const hasRealDefaultBell = bellSchedules.some(
    (b: any) => b.isDefault && getPeriodCount(b) > 1,
  )

  // Set as Current, behind the browser confirm (moved from the tab's YearsStep wiring).
  const requestSetCurrent = (year: any) => {
    const yid = year?.yearId || year?.id
    // Defense-in-depth: should never fire — every AY in the
    // list comes from `tenantService.getAcademicYears` which
    // guarantees `yearId`. But silent failure leaves the
    // operator confused (button click → nothing happens). If
    // a future API change drops the field, surface it.
    if (!yid) {
      toast.error(t('academicSetup.toasts.missingYearId'))
      return
    }
    const otherCurrent = years.find(
      (y: any) => y.isCurrent === true && (y.yearId || y.id) !== yid,
    )
    const message = otherCurrent
      ? t('academicSetup.confirmCurrent.replacing', { year: yearName(year, schoolCalendarSystem), current: yearName(otherCurrent, schoolCalendarSystem) })
      : t('academicSetup.confirmCurrent.default', { year: yearName(year, schoolCalendarSystem) })
    if (confirm(message)) {
      setCurrentYearMutation.mutate(yid)
    }
  }

  const steps: YearStep[] = [
    { id: 'dates', completed: years.length > 0 },
    { id: 'terms', completed: sessions.length > 0 },
    { id: 'holidays', completed: (calendarStats as any)?.totalDays > 0 },
    { id: 'day', completed: school?.status === 'active' || hasRealDefaultBell },
  ]
  // The old tab opened on the first step that isn't done.
  const firstIncomplete: StepId = steps.find(s => !s.completed)?.id || 'dates'

  return {
    localeDefaults,
    schoolCalendarSystem,
    years,
    yearsLoading,
    activeYear,
    activeYearId,
    currentYear,
    driftedActiveYear,
    sessions,
    calendarStats,
    bellSchedules,
    steps,
    firstIncomplete,
    isSettled: !yearsLoading && !sessionsLoading && !statsLoading && !bellLoading,
    isCreateYearOpen,
    setIsCreateYearOpen,
    yearToEdit,
    setYearToEdit,
    yearToActivate,
    setYearToActivate,
    createYearMutation,
    updateYearMutation,
    activateYearMutation,
    setCurrentYearMutation,
    requestSetCurrent,
  }
}
