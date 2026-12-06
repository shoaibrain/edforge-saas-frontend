/** Step 4, A school day: the bell schedules and class periods. */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { Plus, Lightbulb } from 'lucide-react'
import { tenantService } from '@/services/tenant.service'
import { Field, Input } from '@edforge/ui'
import { useApplyBellSchedulePreset, useCreateBellSchedule } from '@/hooks/useBellSchedules'
import { useWriteErrorToast } from '@/hooks/useWriteErrorToast'
import { BellScheduleCard } from '@/components/settings/bell-schedule/BellScheduleCard'
import { ClassPeriodsPanel } from '@/components/settings/bell-schedule/ClassPeriodsPanel'
import { schoolToday } from '@edforge/date-utils'
import { getPeriodCount } from './shared'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'

// ============================================================================
// STEP 4: BELL SCHEDULE
// ============================================================================

export function SchoolDayStep({ schoolId, bellSchedules, activeYear, calendarSystem }: {
  schoolId: string
  bellSchedules: any[]
  activeYear: any
  calendarSystem: string
}) {
  const { t } = useTranslation('settings')
  const onWriteError = useWriteErrorToast()
  const canCreate = usePermission('create', 'scheduling', schoolId)
  const canEdit = usePermission('edit', 'scheduling', schoolId)
  const canDelete = usePermission('delete', 'scheduling', schoolId)
  // P1 — single predicate used by auto-promote-on-apply, the "no usable
  // default" banner, AND the setup/manage page mode (below).
  const hasRealDefaultBell = bellSchedules.some(
    (b: any) => b.isDefault && getPeriodCount(b) > 1,
  )

  // Setup vs Manage mode. Until the school has a *usable* default the page is
  // in first-run setup: templates lead, the explainer is offered. Once a real
  // default exists it's a management surface — templates + explainer collapse
  // behind their buttons so the schedule list is the focus. Overrides (null =
  // follow the data-driven default) let the operator re-open either on demand.
  const isSetupMode = !hasRealDefaultBell
  const [showHowItWorksOverride, setShowHowItWorksOverride] = useState<boolean | null>(null)
  const showHowItWorks = showHowItWorksOverride ?? (bellSchedules.length === 0)
  const [showTemplatesOverride, setShowTemplatesOverride] = useState<boolean | null>(null)
  const showTemplates = canCreate && (showTemplatesOverride ?? isSetupMode)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newName, setNewName] = useState('')
  const createBellSchedule = useCreateBellSchedule(schoolId)
  const applyPreset = useApplyBellSchedulePreset(schoolId)

  // Fetch school config for default period times
  const { data: schoolConfig } = useQuery<any>({
    queryKey: schoolConfigurationKey(schoolId),
    queryFn: () => tenantService.getSchoolConfiguration(schoolId),
    enabled: !!schoolId,
    staleTime: SCHOOL_READ_STALE_MS,
  })
  const defaultStartTime = schoolConfig?.startTime || '08:00'
  const defaultPeriodDuration = schoolConfig?.periodDuration || 45

  // The server picks the periods from the tenant's archetype.
  const templates: { type: 'academic' | 'exam_day'; label: string; desc: string; primary: boolean }[] = [
    {
      type: 'academic',
      label: t('academicSetup.bellSchedule.templates.academic.name'),
      desc: t('academicSetup.bellSchedule.templates.academic.description'),
      primary: true,
    },
    {
      type: 'exam_day',
      label: t('academicSetup.bellSchedule.templates.examDay.name'),
      desc: t('academicSetup.bellSchedule.templates.examDay.description'),
      primary: false,
    },
  ]

  const applyTemplate = (type: 'academic' | 'exam_day') => {
    applyPreset.mutate(
      {
        type,
        effectiveDate: schoolToday(),
        // P1 — auto-promote when there is no *real* default yet; the backend
        // demotes the old default.
        isDefault: type === 'academic' && !hasRealDefaultBell,
      },
      {
        onSuccess: () => {
          toast.success(t('academicSetup.bellSchedule.toasts.scheduleCreated'))
          setShowTemplatesOverride(false)
        },
        onError: onWriteError,
      },
    )
  }

  const createSchedule = () => {
    if (!newName.trim()) return
    const [h, m] = defaultStartTime.split(':').map(Number)
    const end = h * 60 + m + defaultPeriodDuration
    createBellSchedule.mutate({
      bellScheduleName: newName.trim(),
      dayType: 'regular',
      effectiveDate: activeYear?.startDate?.split('T')[0] || schoolToday(),
      // P1 — same auto-promote rule as applyTemplate.
      isDefault: !hasRealDefaultBell,
      isActive: true,
      classPeriods: [{
        classPeriodName: 'Period 1',
        periodNumber: 0,
        periodType: 'instructional',
        startTime: defaultStartTime,
        endTime: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`,
        durationMinutes: defaultPeriodDuration,
        isAcademic: true,
      }],
    }, {
      onSuccess: () => {
        toast.success(t('academicSetup.bellSchedule.toasts.scheduleCreated'))
        setShowCreateForm(false)
        setNewName('')
      },
      onError: onWriteError,
    })
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-bold text-[rgb(var(--text-primary))]">{t('schoolYearPage.steps.day')}</h2>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{t('academicSetup.bellSchedule.description')}</p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <button onClick={() => setShowTemplatesOverride(!showTemplates)} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
              {t('academicSetup.bellSchedule.useTemplate')}
            </button>
            <button onClick={() => setShowCreateForm(true)} className="phone:min-h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg flex items-center gap-1.5 hover:opacity-90 transition-opacity">
              <Plus className="w-3.5 h-3.5" /> {t('schoolBellSchedule.actions.newSchedule')}
            </button>
          </div>
        )}
      </div>

      {/* How it works — collapsible */}
      <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl mb-3 overflow-hidden">
        <div className="px-4 py-3 flex items-center justify-between border-b border-[rgb(var(--border-primary)/0.2)]">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-[rgb(var(--state-warning-bg))] flex items-center justify-center text-[rgb(var(--text-secondary))]">
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
            </div>
            <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('schoolBellSchedule.howItWorks.title')}</h3>
          </div>
          <button onClick={() => setShowHowItWorksOverride(!showHowItWorks)} className="phone:min-h-11 px-2.5 py-1 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))]">
            {showHowItWorks ? t('academicSetup.bellSchedule.collapse') : t('academicSetup.bellSchedule.expand')}
          </button>
        </div>
        {showHowItWorks && (
          <div className="p-4 grid grid-cols-3 phone:grid-cols-1 gap-2.5">
            {[
              {
                step: '1',
                title: t('schoolBellSchedule.howItWorks.steps.create.label'),
                desc: t('schoolBellSchedule.howItWorks.steps.create.sub'),
              },
              {
                step: '2',
                title: t('schoolBellSchedule.howItWorks.steps.periods.label'),
                desc: t('schoolBellSchedule.howItWorks.steps.periods.sub'),
              },
              {
                step: '3',
                title: t('schoolBellSchedule.howItWorks.steps.calendar.label'),
                desc: t('schoolBellSchedule.howItWorks.steps.calendar.sub'),
              },
            ].map(s => (
              <div key={s.step} className="bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)] rounded-lg p-3 text-center">
                <div className="text-lg mb-1.5">{s.step}</div>
                <div className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-0.5">{s.title}</div>
                <div className="text-xs text-[rgb(var(--text-tertiary))]">{s.desc}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inline Create Form */}
      {showCreateForm && (
        <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl mb-3 p-4">
          <h4 className="text-xs font-semibold text-[rgb(var(--text-primary))] mb-2.5">
            {t('schoolBellSchedule.scheduleForm.newTitle')}
          </h4>
          <Field label={t('schoolBellSchedule.scheduleForm.scheduleName')} required density="compact" className="mb-2.5">
            <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder={t('academicSetup.bellSchedule.scheduleNamePlaceholder')} />
          </Field>
          <p className="text-xs text-[rgb(var(--text-tertiary))] mb-2.5">
            {t('academicSetup.bellSchedule.createHint')}
          </p>
          <div className="flex justify-end gap-2">
            <button onClick={() => { setShowCreateForm(false); setNewName('') }} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
              {t('common.cancel')}
            </button>
            <button
              onClick={createSchedule}
              disabled={!newName.trim() || createBellSchedule.isPending}
              className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
            >
              {createBellSchedule.isPending
                ? t('academicSetup.actions.creating')
                : t('academicSetup.bellSchedule.createSchedule')}
            </button>
          </div>
        </div>
      )}

      {/* Template Picker */}
      {showTemplates && (
      <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl mb-3 overflow-hidden">
        <div className="px-4 py-3 border-b border-[rgb(var(--border-primary)/0.2)]">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-lg bg-[rgba(55,138,221,0.1)] flex items-center justify-center text-sm">📄</div>
            <div>
              <h3 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{t('schoolBellSchedule.actions.startFromTemplate')}</h3>
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('academicSetup.bellSchedule.templateHint')}</p>
            </div>
          </div>
        </div>
        <div className="p-4 space-y-2">
          {templates.map(template => (
            <div key={template.type} className={`flex items-center justify-between px-3 py-2.5 rounded-lg border ${
              template.primary
                ? 'bg-[rgba(55,138,221,0.04)] border-[rgba(55,138,221,0.1)]'
                : 'bg-[rgb(var(--background-tertiary))] border-[rgb(var(--border-primary)/0.2)]'
            }`}>
              <div>
                <div className="text-xs font-semibold text-[rgb(var(--text-primary))]">{template.label}</div>
                <div className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">{template.desc}</div>
              </div>
              <button
                onClick={() => applyTemplate(template.type)}
                disabled={applyPreset.isPending}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                  template.primary
                    ? 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90'
                    : 'border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]'
                } disabled:opacity-50`}
              >
                {t('academicSetup.actions.applyTemplate')}
              </button>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* Bell Schedule list or empty state */}
      {bellSchedules.length > 0 ? (
        <div className="space-y-2">
          {!hasRealDefaultBell && (
            <div
              data-testid="bell-schedule-no-default-banner"
              className="bg-[rgb(var(--state-warning-bg))] border border-[rgb(var(--state-warning-border)/0.35)] text-[rgb(var(--state-warning-fg))] rounded-lg px-3 py-2.5 flex items-start gap-2 text-xs leading-relaxed"
            >
              <span aria-hidden className="text-sm leading-none mt-px">⚠</span>
              <div className="flex-1">
                <span className="font-semibold">{t('academicSetup.bellSchedule.noDefaultTitle')}</span>{' '}
                {t('academicSetup.bellSchedule.noDefaultDescription')}{' '}
                <span className="font-semibold">{t('schoolBellSchedule.actions.setAsDefault')}</span>.
              </div>
            </div>
          )}
          {bellSchedules.map((sched: any) => (
            <BellScheduleCard
              key={sched.bellScheduleId}
              schoolId={schoolId}
              schedule={sched}
              calendarSystem={calendarSystem}
              canEdit={canEdit}
              canDelete={canDelete}
            />
          ))}
        </div>
      ) : (
        <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-xl">
          <div className="p-10 text-center">
            <div className="text-3xl opacity-40 mb-3">🕐</div>
            <h3 className="text-sm font-semibold text-[rgb(var(--text-secondary))] mb-1.5">
              {t('academicSetup.bellSchedule.emptyTitle')}
            </h3>
            <p className="text-xs text-[rgb(var(--text-tertiary))] max-w-72 mx-auto leading-relaxed mb-4">
              {t('academicSetup.bellSchedule.emptyDescription')}
            </p>
            {canCreate && (
              <button onClick={() => setShowCreateForm(true)} className="phone:min-h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] text-xs font-medium px-3 py-1.5 rounded-lg hover:opacity-90 transition-opacity">
                {t('academicSetup.bellSchedule.createFirstSchedule')}
              </button>
            )}
          </div>
        </div>
      )}

      <ClassPeriodsPanel schoolId={schoolId} canCreate={canCreate} canEdit={canEdit} canDelete={canDelete} />
    </div>
  )
}
