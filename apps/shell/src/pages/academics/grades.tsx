/**
 * Grade levels (`/academics/setup/grades`): the grades the header's school
 * teaches, read from and written to `School.enabledGradeLevels` through
 * `PATCH /schools/{id}/grade-levels`.
 *
 * Moved from the school page's Grade Levels tab (SS18). The catalog is the
 * fixed global set (`GRADE_LEVEL_OPTIONS`); a school picks which codes it
 * runs. Grades show by the school's own class names; how each one is reported
 * sits behind "How these are reported".
 *
 * Permission: `gradelevels:edit` at this school, checked here; without it the
 * page reads, with a note, and every box is disabled.
 */

import { gradeLabel } from '@/components/settings/school-wizard/school-wizard.labels'
import { useId, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronDown } from 'lucide-react'
import {
  GRADE_LEVEL_DESCRIPTOR_CATALOG,
  GRADE_LEVEL_OPTIONS,
  GRADE_RANGE_TO_DESCRIPTOR,
  type UpdateSchoolGradeLevelsDto,
} from '@aibrains/shared-types'
import type { School } from '@edforge/types'
import { usePermission } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { Checkbox, InlineAlert } from '@edforge/ui'
import { tenantService } from '@/services/tenant.service'
import { serverErrorMessage } from '@/lib/settings/server-errors'
import { cn } from '@/lib/utils'
import { SettingsCard, SettingsEyebrow, SettingsLine, SettingsRow, UnsavedChangesBar } from '@/components/settings/SettingsShared'
import { SchoolPageFrame, useSchoolPage } from '@/pages/settings/school/useSchoolPage'
import { useSetupBack } from '@/pages/settings/phone/shared'
import { useArchetype } from '@/lib/settings/archetype'
import { gradeCodesFor } from '@/lib/settings/archetype-options'

// ============================================================================
// CATALOG GROUPING (display only — code identity is what's persisted)
// ============================================================================

const BANDS = [
  { id: 'earlyChildhood', codes: ['ECD', 'PPC', 'PG', 'NUR', 'LKG', 'UKG', 'PK', 'K'] },
  { id: 'primary', codes: ['1', '2', '3', '4', '5'] },
  { id: 'middle', codes: ['6', '7', '8'] },
  { id: 'high', codes: ['9', '10', '11', '12'] },
] as const


const DESCRIPTOR_NAMES = new Map(GRADE_LEVEL_DESCRIPTOR_CATALOG.entries.map((e) => [e.code, e.displayName]))

function descriptorName(code: string, language: string | undefined): string {
  const names = DESCRIPTOR_NAMES.get(code)
  if (!names) return code
  return (language?.startsWith('ne') ? names['ne-NP'] : undefined) ?? names.en
}

/**
 * The selected codes in catalog order: the backend stores the array as sent,
 * so sending it sorted keeps the list from reordering on refetch.
 */
function orderByCatalog(selected: Set<string>): string[] {
  return GRADE_LEVEL_OPTIONS.filter((o) => selected.has(o.value)).map((o) => o.value)
}

// ============================================================================
// PAGE
// ============================================================================

export default function SchoolGradesPage() {
  const { t } = useTranslation('settings')
  const { t: tNav } = useTranslation('nav')
  const page = useSchoolPage()
  const back = useSetupBack(tNav('module.academics'), '/academics')
  return (
    <SchoolPageFrame page={page} back={back} title={t('schoolPages.grades.title')} lead={t('schoolPages.grades.lead')}>
      {(school, schoolId) => <GradeLevels key={schoolId} schoolId={schoolId} school={school} />}
    </SchoolPageFrame>
  )
}

function GradeLevels({ schoolId, school }: { schoolId: string; school: School }) {
  const { t } = useTranslation('settings')
  const canEdit = usePermission('edit', 'gradelevels', schoolId)
  const queryClient = useQueryClient()

  const initial = useMemo(() => new Set<string>(school.enabledGradeLevels ?? []), [school.enabledGradeLevels])
  const [selected, setSelected] = useState<Set<string>>(initial)
  const archetype = useArchetype()
  // The archetype's own grades, plus any the school already has so none is hidden while enabled.
  const bands = useMemo(() => {
    const codes = gradeCodesFor(archetype)
    return BANDS.map((band) => ({ id: band.id, codes: band.codes.filter((code) => !codes || codes.includes(code) || initial.has(code)) })).filter(
      (band) => band.codes.length > 0,
    )
  }, [archetype, initial])
  const offered = bands.reduce((n, band) => n + band.codes.length, 0)

  const isDirty = useMemo(() => {
    if (selected.size !== initial.size) return true
    for (const code of selected) if (!initial.has(code)) return true
    return false
  }, [selected, initial])

  const mutation = useMutation({
    mutationFn: (dto: UpdateSchoolGradeLevelsDto) => tenantService.patchSchoolGradeLevels(schoolId, dto),
    onSuccess: (updated) => {
      queryClient.setQueryData(['school', schoolId], updated)
      queryClient.invalidateQueries({ queryKey: ['school', schoolId] })
      toast.success(t('schoolPages.grades.saved'))
    },
    onError: (err: unknown) => toast.error(serverErrorMessage(err, t)),
  })

  function toggle(code: string) {
    if (!canEdit) return
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  function save() {
    const payload = orderByCatalog(selected)
    if (payload.length === 0) {
      toast.error(t('schoolPages.grades.pickOne'))
      return
    }
    mutation.mutate({ enabledGradeLevels: payload })
  }

  return (
    <>
      {!canEdit && <InlineAlert variant="info">{t('schoolPages.grades.readOnly')}</InlineAlert>}

      <SettingsCard
        title={t('schoolPages.grades.cardTitle')}
        description={t('schoolPages.grades.cardSub')}
        footer={t('schoolPages.grades.picked', { count: selected.size, total: offered })}
      >
        <div>
          {bands.map((band) => (
            <SettingsRow
              key={band.id}
              stacked
              title={t(`schoolPages.grades.bands.${band.id}`)}
              action={
                <span className="grid w-full grid-cols-1 gap-x-4 gap-y-2.5 font-normal sm:grid-cols-2 lg:grid-cols-4">
                  {band.codes.map((code) => (
                    <Checkbox
                      key={code}
                      label={gradeLabel(t, code)}
                      checked={selected.has(code)}
                      disabled={!canEdit}
                      onChange={() => toggle(code)}
                    />
                  ))}
                </span>
              }
            />
          ))}
        </div>
      </SettingsCard>

      <ReportingDisclosure />

      <UnsavedChangesBar
        isDirty={isDirty}
        onReset={() => setSelected(new Set(initial))}
        onSave={save}
        isSaving={mutation.isPending}
        message={selected.size === 0 ? t('schoolPages.grades.pickOne') : undefined}
      />
    </>
  )
}

// ============================================================================
// HOW THESE ARE REPORTED
// ============================================================================

function ReportingDisclosure() {
  const { t, i18n } = useTranslation('settings')
  const [open, setOpen] = useState(false)
  const panelId = useId()

  return (
    <SettingsCard label={t('schoolPages.grades.reporting.toggle')} bodyClassName="gap-3 py-3.5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-lg text-left text-sm font-semibold text-[rgb(var(--text-primary))] focus-visible:outline-2 focus-visible:outline-[rgb(var(--border-focus))]"
      >
        {t('schoolPages.grades.reporting.toggle')}
        <ChevronDown
          className={cn('h-4 w-4 flex-none text-[rgb(var(--text-tertiary))] transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={panelId} className="flex flex-col gap-3">
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('schoolPages.grades.reporting.lead')}</p>
          <SettingsEyebrow>{t('schoolPages.grades.reporting.eyebrow')}</SettingsEyebrow>
          <div className="flex flex-col gap-1.5">
            {GRADE_LEVEL_OPTIONS.map((option) => {
              const descriptor = GRADE_RANGE_TO_DESCRIPTOR[option.value]
              if (!descriptor) return null
              return (
                <SettingsLine key={option.value} label={gradeLabel(t, option.value)}>
                  {descriptorName(descriptor, i18n?.language)}
                </SettingsLine>
              )
            })}
          </div>
        </div>
      )}
    </SettingsCard>
  )
}
