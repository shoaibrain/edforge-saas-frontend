/**
 * The right panel's settings, shared by One student and Batch: due date,
 * the balance brought forward, and a note. Period and academic year live
 * with the fees (`PeriodControl`).
 */

import { useId, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { DateInput, Switch, Textarea } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { bsSubOf } from '../invoice-detail/invoice-detail-utils'
import { localDatePlus, localEndOfMonth, type InvoiceSettings } from './types'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { localDateOf } from '../../../utils/school-date'
import { LINK_BUTTON } from './styles'

const NOTES_MAX = 500

interface InvoiceSettingsFieldsProps {
  value: InvoiceSettings
  onChange: (next: InvoiceSettings) => void
  settings: ResolvedSettings
  variant: 'one' | 'batch'
  /** Replaces the brought-forward help text, e.g. with the student's figures. */
  broughtForwardHint?: ReactNode
  showErrors?: boolean
}

export function InvoiceSettingsFields({ value, onChange, settings, variant, broughtForwardHint, showErrors }: InvoiceSettingsFieldsProps) {
  const { t } = useTranslation('payments')
  const schoolToday = useSchoolToday()
  const id = useId()
  const [noteOpen, setNoteOpen] = useState(!!value.notes)
  const set = (patch: Partial<InvoiceSettings>) => onChange({ ...value, ...patch })
  const dueBs = bsSubOf(value.dueDate, settings)

  return (
    <div className="space-y-4">
      <div>
        <DateInput
          label={t('generateInvoices.settings.dueDate')}
          value={value.dueDate}
          today={schoolToday}
          onChange={(dueDate) => set({ dueDate })}
          calendarSystem={settings.calendarSystem}
          error={showErrors && !value.dueDate ? t('generateInvoices.settings.dueRequired') : undefined}
        />
        {dueBs && <p className="mt-1 font-mono text-xs text-[rgb(var(--text-tertiary))]">BS {dueBs}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(
            [
              ['dueIn15', () => localDatePlus(15, localDateOf(schoolToday))],
              ['dueIn30', () => localDatePlus(30, localDateOf(schoolToday))],
              ['dueEndOfMonth', () => localEndOfMonth(localDateOf(schoolToday))],
            ] as const
          ).map(([key, pick]) => (
            <button
              key={key}
              type="button"
              onClick={() => set({ dueDate: pick() })}
              className="h-7 rounded-md border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-2.5 text-xs text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-secondary))]"
            >
              {t(`generateInvoices.settings.${key}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-[rgb(var(--background-secondary))] p-3">
        <Switch
          size="sm"
          checked={value.includeBalanceBroughtForward}
          onChange={(includeBalanceBroughtForward) => set({ includeBalanceBroughtForward })}
          label={t('generateInvoices.settings.broughtForward')}
          description={broughtForwardHint ?? t('generateInvoices.settings.broughtForwardHelp')}
        />
      </div>

      {noteOpen ? (
        <div>
          <label htmlFor={`${id}-note`} className="mb-1.5 block text-sm font-medium text-[rgb(var(--text-secondary))]">
            {t('generateInvoices.settings.note')}
          </label>
          <Textarea
            id={`${id}-note`}
            value={value.notes}
            onChange={(e) => set({ notes: e.target.value })}
            rows={3}
            maxLength={NOTES_MAX}
            placeholder={t('generateInvoices.settings.notePlaceholder')}
          />
        </div>
      ) : (
        <button type="button" onClick={() => setNoteOpen(true)} className={LINK_BUTTON}>
          <Plus className="h-3.5 w-3.5" />
          {t(variant === 'batch' ? 'generateInvoices.settings.addNoteBatch' : 'generateInvoices.settings.addNote')}
        </button>
      )}
    </div>
  )
}
