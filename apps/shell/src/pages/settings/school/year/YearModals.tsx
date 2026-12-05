/** Create, edit and open (activate) a school year. Moved as they were from the old AcademicSetupTab. */
import { useState, useEffect } from 'react'
import { useTranslation } from '@edforge/i18n'
import { AlertCircle, Lock } from 'lucide-react'
import type { UpdateAcademicYearDto } from '@aibrains/shared-types'
import { DateInput, Field, Input } from '@edforge/ui'
import { addIsoDays, bsOf } from '@edforge/date-utils'
import { FirstYearFreezeNote } from '@/components/settings/academic-setup/FirstYearFreezeNote'
import type { CreateAcademicYearWithTerms } from './shared'
import { yearName } from './shared'

/**
 * The name a new year gets from its dates, in the school's calendar: "2083" for a Bikram Sambat
 * year from 1 Baishakh to 30 Chaitra, "2026-2027" for a Gregorian one across two years (#752 CAL-4).
 * Read from the date strings, never through the viewer's time zone.
 */
export function defaultYearName(startDate: string, endDate: string, calendarSystem: string): string {
  const yearOf = (day: string) => (calendarSystem === 'bikram_sambat' ? bsOf(day.slice(0, 10))?.year : undefined) ?? Number(day.slice(0, 4))
  const sy = yearOf(startDate)
  const ey = yearOf(endDate)
  return sy === ey ? `${sy}` : `${sy}-${ey}`
}

// ============================================================================
// CREATE ACADEMIC YEAR MODAL
// ============================================================================

export function CreateAcademicYearModal({ isOpen, onClose, onSubmit, isLoading, schoolId, calendarSystem = 'gregorian' }: {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: CreateAcademicYearWithTerms) => void
  isLoading: boolean
  schoolId: string
  calendarSystem?: string
}) {
  const { t } = useTranslation('settings')
  const [name, setName] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Sprint C4 — same change as in school-academic-years.tsx: AY creation
  // no longer auto-creates sessions. The user picks a template (or creates
  // each one explicitly) on the Sessions & Terms step after the AY exists.

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      schoolId,
      name,
      startDate,
      endDate,
      calendarType: 'semester',
    })
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-[rgb(var(--background-overlay)/0.50)] backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-2xl shadow-xl p-5">
        <h2 className="text-sm font-bold text-[rgb(var(--text-primary))] mb-3">{t('academicSetup.yearModal.createTitle')}</h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 phone:grid-cols-1 gap-3">
            <div>
              <DateInput
                label={t('academicSetup.fields.startDate')}
                value={startDate}
                onChange={(iso: string) => {
                  setStartDate(iso)
                  if (iso && endDate) setName(defaultYearName(iso, endDate, calendarSystem))
                }}
                calendarSystem={calendarSystem}
                // With the end chosen first, open about a year before it (#752 CAL-13).
                today={endDate ? addIsoDays(endDate, -364) : undefined}
                className="w-full"
              />
            </div>
            <div>
              <DateInput
                label={t('academicSetup.fields.endDate')}
                value={endDate}
                onChange={(iso: string) => {
                  setEndDate(iso)
                  if (startDate && iso) setName(defaultYearName(startDate, iso, calendarSystem))
                }}
                calendarSystem={calendarSystem}
                // Open where a year from the chosen start ends, not on this month (#752 CAL-13).
                today={startDate ? addIsoDays(startDate, 364) : undefined}
                className="w-full"
              />
            </div>
          </div>

          <Field label={t('academicSetup.fields.yearName')} required density="compact">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder={calendarSystem === 'bikram_sambat' ? t('academicSetup.yearModal.bsPlaceholder') : t('academicSetup.yearModal.adPlaceholder')}
            />
          </Field>

          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)]">
            <AlertCircle className="w-3.5 h-3.5 text-[rgb(var(--text-tertiary))] mt-0.5 flex-shrink-0" />
            <p className="text-xs text-[rgb(var(--text-tertiary))] leading-relaxed">
              {t('academicSetup.yearModal.planningNoticePrefix')}{' '}
              <b>{t('academicSetup.steps.sessions')}</b>{' '}
              {t('academicSetup.yearModal.planningNoticeSuffix')}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isLoading || !name || !startDate || !endDate}
              className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
            >
              {isLoading ? t('academicSetup.actions.creating') : t('academicSetup.actions.createAcademicYear')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ============================================================================
// EDIT ACADEMIC YEAR MODAL
// ============================================================================

export function EditAcademicYearModal({ isOpen, year, onClose, onSubmit, isLoading, calendarSystem = 'gregorian' }: {
  isOpen: boolean
  year: any
  onClose: () => void
  onSubmit: (data: UpdateAcademicYearDto) => void
  isLoading: boolean
  calendarSystem?: string
}) {
  const { t } = useTranslation('settings')
  const [name, setName] = useState(year?.name || '')
  const [startDate, setStartDate] = useState(year?.startDate || '')
  const [endDate, setEndDate] = useState(year?.endDate || '')

  useEffect(() => {
    if (year) {
      setName(year.name || '')
      setStartDate(year.startDate || '')
      setEndDate(year.endDate || '')
    }
  }, [year])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({ name, startDate, endDate })
  }

  if (!isOpen || !year) return null
  const canEdit = year.status === 'planning'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-[rgb(var(--background-overlay)/0.50)] backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-2xl shadow-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[rgb(var(--text-primary))]">
            {canEdit ? t('academicSetup.yearModal.editTitle') : t('academicSetup.yearModal.viewTitle')}
          </h2>
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
            year.status === 'planning' ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]'
              : year.status === 'active' ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]'
              : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-tertiary))]'
          }`}>
            {t(`academicSetup.status.${year.status}`, { defaultValue: year.status?.charAt(0).toUpperCase() + year.status?.slice(1) })}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label={t('academicSetup.fields.yearName')} required density="compact">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={!canEdit}
            />
          </Field>

          <div className="grid grid-cols-2 phone:grid-cols-1 gap-3">
            <div>
              <DateInput
                label={t('academicSetup.fields.startDate')}
                value={startDate}
                onChange={(iso: string) => setStartDate(iso)}
                calendarSystem={calendarSystem}
                disabled={!canEdit}
                className="w-full"
              />
            </div>
            <div>
              <DateInput
                label={t('academicSetup.fields.endDate')}
                value={endDate}
                onChange={(iso: string) => setEndDate(iso)}
                calendarSystem={calendarSystem}
                today={startDate ? addIsoDays(startDate, 364) : undefined}
                disabled={!canEdit}
                className="w-full"
              />
            </div>
          </div>

          {!canEdit && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)]">
              <Lock className="w-3.5 h-3.5 text-[rgb(var(--text-tertiary))] mt-0.5 flex-shrink-0" />
              <p className="text-xs text-[rgb(var(--text-tertiary))]">
                {t('academicSetup.yearModal.lockedNotice', { status: t(`academicSetup.status.${year.status}`, { defaultValue: year.status }) })}
              </p>
            </div>
          )}

          {canEdit && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[rgb(var(--background-tertiary))] border border-[rgb(var(--border-primary)/0.2)]">
              <AlertCircle className="w-3.5 h-3.5 text-[rgb(var(--text-tertiary))] mt-0.5 flex-shrink-0" />
              <p className="text-xs text-[rgb(var(--text-tertiary))]">
                {t('academicSetup.yearModal.activationLocksNotice')}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
              {canEdit ? t('common.cancel') : t('common.close')}
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={isLoading || !name || !startDate || !endDate}
                className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
              >
                {isLoading ? t('academicSetup.actions.saving') : t('common.saveChanges')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}

// ============================================================================
// ACTIVATE CONFIRMATION MODAL
// ============================================================================

export function ActivateConfirmModal({ isOpen, year, onClose, onConfirm, isLoading, calendarSystem }: {
  isOpen: boolean
  year: any
  onClose: () => void
  onConfirm: () => void
  isLoading: boolean
  calendarSystem?: string
}) {
  const { t } = useTranslation('settings')
  if (!isOpen || !year) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-[rgb(var(--background-overlay)/0.50)] backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-[rgb(var(--background-primary))] border border-[rgb(var(--border-primary)/0.2)] rounded-2xl shadow-xl p-5">
        <h2 className="text-sm font-bold text-[rgb(var(--text-primary))] mb-2">{t('academicSetup.activate.title')}</h2>
        <p className="text-xs text-[rgb(var(--text-secondary))] mb-3">
          {t('academicSetup.activate.intro')} <strong>{yearName(year, calendarSystem)}</strong>. {t('academicSetup.activate.actionLeadIn')}
        </p>

        <ul className="space-y-2 text-xs text-[rgb(var(--text-secondary))] mb-4">
          <li className="flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-[rgb(var(--state-warning-fg))] mt-0.5 flex-shrink-0" />
            <span>{t('academicSetup.activate.lockDates')}</span>
          </li>
          <li className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[rgb(var(--state-warning-fg))] mt-0.5 flex-shrink-0" />
            <span>{t('academicSetup.activate.deactivateCurrent')}</span>
          </li>
          <li className="flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[rgb(var(--state-danger-fg))] mt-0.5 flex-shrink-0" />
            <span className="text-[rgb(var(--state-danger-fg))]">{t('academicSetup.activate.cannotReverse')}</span>
          </li>
        </ul>

        <div className="mb-4">
          <FirstYearFreezeNote />
        </div>

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
            {t('common.cancel')}
          </button>
          <button
            onClick={onConfirm}
            disabled={isLoading}
            className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
          >
            {isLoading ? t('academicSetup.actions.activating') : t('academicSetup.actions.activateYear')}
          </button>
        </div>
      </div>
    </div>
  )
}
