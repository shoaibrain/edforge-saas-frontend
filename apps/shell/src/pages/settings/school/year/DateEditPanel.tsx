/** Change one day of the calendar: what kind of day it is, and whether it is a school day. */
import { useState, useEffect } from 'react'
import type { CalendarEventDescriptor } from '@aibrains/shared-types'
import { Field, Input, Select } from '@edforge/ui'
import { bsMonthName, bsOf, schoolDayOf, useSchoolSettings } from '@edforge/date-utils'
import { EVENT_TYPE_COLORS, OPERATOR_SELECTABLE_TYPES, INSTRUCTIONAL_TYPES } from '@/components/calendar/event-types'
import { CURATED_OPTIONS_FOR_DROPDOWN, decodeCalendarEvent, encodeCuratedOption, getCuratedMeta } from '@/components/calendar/single-day-curated-options'
import type { CuratedSingleDayKey, CalendarEventInput } from '@/components/calendar/single-day-curated-options'

// ============================================================================
// DATE EDIT PANEL (inline, below calendar grid)
// ============================================================================

// Sprint S2.8 + S2.5 — operator-selectable types now come from the single
// source of truth in ./calendar/event-types.ts. exam_window is correctly
// excluded because it's server-managed (auto-synced from
// GradingPeriod.examStartDate/examEndDate); if the operator manually
// picked it, the auto-sync wouldn't know to clean it up later.
const CALENDAR_EVENT_TYPES = OPERATOR_SELECTABLE_TYPES

// Pick the most-specific event type from a CalendarDate row. Prefers
// overlay events (exam_window, school_program, holiday, etc.) over the
// underlying instructional baseline so the operator sees the meaningful
// event preselected when they click on an exam day.
function pickSpecificEventType(dateEntry: any, fallback = 'instructional_day'): string {
  const events = (dateEntry?.calendarEvents ?? []) as Array<{ eventType: string }>
  if (events.length === 0) return fallback
  const specific = events.find(e => e.eventType !== 'instructional_day' && e.eventType !== 'non_instructional_day')
  return specific?.eventType ?? events[0].eventType ?? fallback
}

// Sprint C4-FE — return the full most-specific event (with audience,
// category, description) so the curated dropdown can decode the
// (eventType, audience) triple correctly on edit-open. Pre-seeded
// PABSON holidays carry `category: 'religious'`; without seeing the
// full event the curated dropdown would fall through to "Other".
function pickSpecificEvent(dateEntry: any): CalendarEventInput | undefined {
  const events = (dateEntry?.calendarEvents ?? []) as CalendarEventInput[]
  if (events.length === 0) return undefined
  const specific = events.find(
    e => e.eventType !== 'instructional_day' && e.eventType !== 'non_instructional_day',
  )
  return specific ?? events[0]
}

export function DateEditPanel({ dateEntry, onClose, onSave, isSaving, calendarSystem }: {
  dateEntry: any
  onClose: () => void
  /**
   * Sprint C4-FE expanded signature — caller receives the full encoded
   * calendar event (eventType + optional audience/category/description)
   * plus the instructional flag. Maps directly onto
   * `UpdateCalendarDateDto.calendarEvents[0]`.
   */
  onSave: (event: CalendarEventInput, isInstructional: boolean) => void
  isSaving: boolean
  calendarSystem?: 'gregorian' | 'bikram_sambat'
}) {
  const timeZone = useSchoolSettings()?.timezone
  const currentEvent = pickSpecificEvent(dateEntry)
  const currentEventType = pickSpecificEventType(dateEntry)
  const currentCuratedKey = decodeCalendarEvent(currentEvent)
  const [curatedKey, setCuratedKey] = useState<CuratedSingleDayKey>(currentCuratedKey)
  // "Other" reveals a raw eventType picker; default to the existing event's
  // type so the operator sees what's currently stored.
  const [rawOverride, setRawOverride] = useState<CalendarEventDescriptor>(
    currentEventType as CalendarEventDescriptor,
  )
  const [isInstructional, setIsInstructional] = useState(dateEntry?.isInstructionalDay ?? true)
  const [description, setDescription] = useState<string>(currentEvent?.description ?? '')

  // Derive the actual eventType that will land server-side from the
  // current curated selection (used by the preview swatch + the
  // auto-instructional toggle).
  const effectiveEventType: CalendarEventDescriptor =
    curatedKey === 'other' ? rawOverride : getCuratedMeta(curatedKey).eventType

  // Reset when dateEntry changes
  useEffect(() => {
    const evt = pickSpecificEvent(dateEntry)
    const key = decodeCalendarEvent(evt)
    setCuratedKey(key)
    setRawOverride((evt?.eventType as CalendarEventDescriptor) ?? 'non_instructional_day')
    setDescription(evt?.description ?? '')
    setIsInstructional(dateEntry?.isInstructionalDay ?? true)
  }, [dateEntry?.date])

  // The entry's calendar day: a date-only value as is, a timestamp in the school's time zone,
  // never the viewer's (#752 CAL-6, CAL-8). Formatted in UTC so it never moves a day.
  const day = schoolDayOf(dateEntry?.date, timeZone)
  const dateLabel = day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    : ''

  // BS date for Nepal schools
  let bsDateLabel = ''
  if (calendarSystem === 'bikram_sambat' && day) {
    const bs = bsOf(day)
    if (bs) bsDateLabel = `${bs.day} ${bsMonthName(bs.month, 'en')} ${bs.year} BS`
  }

  const colorCfg = (EVENT_TYPE_COLORS as Record<string, { bg: string; dot: string; label: string }>)[effectiveEventType] || EVENT_TYPE_COLORS.other

  // Description from the most-specific event (matches the eventType chosen
  // above), falling back to events[0] then empty string.
  const specificForLabel = (dateEntry?.calendarEvents ?? []).find((e: any) =>
    e.eventType === effectiveEventType,
  )
  const holidayName = specificForLabel?.description || dateEntry?.calendarEvents?.[0]?.description || ''
  const isWeekend = dateEntry?.isWeekend
  const isWeekendWithHoliday = isWeekend && dateEntry?.calendarEvents?.[0]?.eventType === 'holiday'

  // Determine the display title
  const displayTitle = isWeekendWithHoliday
    ? 'Weekend'
    : holidayName || colorCfg.label

  // Info card border color
  const infoBorderColor = isWeekendWithHoliday || isWeekend
    ? 'rgb(var(--border-primary) / 0.2)'
    : currentEventType === 'holiday'
      ? 'rgb(var(--state-danger-border) / 0.3)'
      : currentEventType === 'instructional_day'
        ? 'rgb(var(--state-success-border) / 0.3)'
        : 'rgb(var(--tint) / 0.2)'

  return (
    <div className="bg-[rgb(var(--background-primary))] border border-[rgb(var(--tint)/0.2)] rounded-xl mb-3 p-3.5">
      {/* Header with close button */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span
            // allow-presentation-style: day-type indicator dot is data-driven (colorCfg.dot)
            className="w-2.5 h-2.5 rounded-full"
            style={{ background: isWeekendWithHoliday ? 'rgb(var(--text-tertiary))' : colorCfg.dot }}
          />
          <h4 className="text-xs font-semibold text-[rgb(var(--text-primary))]">{displayTitle}</h4>
        </div>
        <button onClick={onClose} className="text-[rgb(var(--text-tertiary))] hover:text-[rgb(var(--text-secondary))] text-sm">✕</button>
      </div>

      {/* Date Info Card */}
      <div
        // allow-presentation-style: info-card bg/border are data-driven (colorCfg.bg / infoBorderColor)
        className="rounded-lg px-3 py-2 mb-2.5 border"
        style={{ background: isWeekendWithHoliday || isWeekend ? 'rgb(var(--background-tertiary))' : colorCfg.bg, borderColor: infoBorderColor }}
      >
        {/* Date display */}
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium text-[rgb(var(--text-secondary))]">{dateLabel}</span>
          <span
            // allow-presentation-style: day-type chip colors are data-driven (colorCfg)
            className="text-xs font-medium px-1.5 py-0.5 rounded"
            style={{ background: colorCfg.bg, color: colorCfg.dot }}
          >
            {colorCfg.label}
          </span>
        </div>

        {/* BS date for Nepal schools */}
        {bsDateLabel && (
          <p className="text-xs font-medium text-[rgb(var(--action-secondary-fg))]  mb-1">{bsDateLabel}</p>
        )}

        {/* Holiday name — shown prominently for proper holidays */}
        {!isWeekend && holidayName && currentEventType === 'holiday' && (
          <p className="text-xs font-medium text-[rgb(var(--text-primary))]">{holidayName}</p>
        )}

        {/* Weekend + Holiday overlap explanation */}
        {isWeekendWithHoliday && holidayName && (
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
            {holidayName} falls on this {dateEntry.dayOfWeek} — counted as weekend, not holiday
          </p>
        )}

        {/* Day metadata */}
        <div className="flex items-center gap-2 text-xs text-[rgb(var(--text-tertiary))] mt-1">
          {dateEntry?.dayOfWeek && (
            <span>{dateEntry.dayOfWeek.charAt(0).toUpperCase() + dateEntry.dayOfWeek.slice(1)}{isWeekend ? ' (Weekend)' : ''}</span>
          )}
          {dateEntry?.dayNumber != null && <span>Day {dateEntry.dayNumber}</span>}
          {dateEntry?.instructionalDayNumber != null && <span>Instructional #{dateEntry.instructionalDayNumber}</span>}
          {dateEntry?.gradingPeriodName && <span>{dateEntry.gradingPeriodName}</span>}
        </div>
      </div>

      {/* Edit section divider */}
      <div className="relative mb-2.5">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-[rgb(var(--border-primary)/0.2)]" />
        </div>
        <div className="relative flex justify-center">
          <span className="px-2 text-xs font-medium uppercase tracking-wider text-[rgb(var(--text-tertiary))] bg-[rgb(var(--background-primary))]">Edit</span>
        </div>
      </div>

      {/* Sprint C4-FE — block-context info pill (when this date is part
          of a multi-day block). Server-side denormalization (PR A)
          exposes blockId/blockName on the date row. */}
      {dateEntry?.blockId && (
        <div className="bg-[rgba(127,119,221,0.06)] border border-[rgba(127,119,221,0.15)] rounded-lg px-3 py-2 mb-2.5 text-xs text-[rgb(var(--text-secondary))]">
          <span className="font-medium">Part of:</span> {dateEntry.blockName ?? 'Multi-day block'}
          {dateEntry.subEventName && (
            <span className="text-[rgb(var(--text-tertiary))]"> · {dateEntry.subEventName}</span>
          )}
          <p className="text-xs text-[rgb(var(--text-tertiary))] mt-0.5">
            Saving an override here keeps the block link but customizes this single day.
          </p>
        </div>
      )}

      {/* Sprint C4-FE — curated event-type dropdown (audit Q2). Operators
          see labelled options like "Staff Professional Development" /
          "Early Release — Students Only" instead of raw `teacher_only` /
          `early_release` enum jargon. Mapping handled in
          single-day-curated-options.ts. */}
      <div className="grid grid-cols-2 phone:grid-cols-1 gap-2.5 mb-2.5">
        <div className="flex flex-col gap-1">
          <Select
            label="Event Type"
            optionalText={null}
            density="compact"
            value={curatedKey}
            onChange={v => {
              if (!v) return
              const newKey = v as CuratedSingleDayKey
              setCuratedKey(newKey)
              // Auto-set instructional from the underlying eventType the
              // curated key resolves to.
              const newType =
                newKey === 'other'
                  ? rawOverride
                  : getCuratedMeta(newKey).eventType
              setIsInstructional(
                (INSTRUCTIONAL_TYPES as string[]).includes(newType) ||
                  getCuratedMeta(newKey).autoInstructional,
              )
            }}
            options={[
              ...CURATED_OPTIONS_FOR_DROPDOWN.map(opt => ({ value: opt.key, label: opt.label })),
              { value: '__divider', label: '────────', disabled: true },
              { value: 'other', label: 'Other (advanced)…' },
            ]}
          />
          <p className="text-xs text-[rgb(var(--text-tertiary))] leading-tight">
            {curatedKey === 'other' ? 'Pick a raw type below' : getCuratedMeta(curatedKey).description}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-[rgb(var(--text-tertiary))]">Instructional Day</label>
          <label className="flex items-center gap-2 py-1.5">
            <input
              type="checkbox"
              checked={isInstructional}
              onChange={e => setIsInstructional(e.target.checked)}
              className="w-3.5 h-3.5 rounded"
            />
            <span className="text-xs text-[rgb(var(--text-secondary))]">
              {isInstructional ? 'Yes — counts toward instruction hours' : 'No — non-instructional'}
            </span>
          </label>
        </div>
      </div>

      {/* "Other" escape hatch — raw eventType dropdown */}
      {curatedKey === 'other' && (
        <div className="mb-2.5">
          <Select
            label="Raw Event Type"
            optionalText={null}
            density="compact"
            value={rawOverride}
            onChange={v => {
              if (!v) return
              const newType = v as CalendarEventDescriptor
              setRawOverride(newType)
              setIsInstructional((INSTRUCTIONAL_TYPES as string[]).includes(newType))
            }}
            options={CALENDAR_EVENT_TYPES.map(t => ({ value: t, label: EVENT_TYPE_COLORS[t]?.label || t }))}
          />
        </div>
      )}

      {/* Optional description (operator notes — stored as the event's
          `description` field; appears in tooltips and reports). */}
      <Field label="Description" optionalText="optional" density="compact" className="mb-2.5">
        <Input
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="e.g., Mid-term Conference Day, Quarter 2 Inservice"
          maxLength={255}
        />
      </Field>

      <div className="flex justify-end gap-2">
        <button onClick={onClose} className="phone:min-h-11 px-3 py-1.5 text-xs font-medium rounded-lg border border-[rgb(var(--border-primary)/0.2)] text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))]">
          Cancel
        </button>
        <button
          onClick={() => onSave(
            encodeCuratedOption(
              curatedKey,
              description,
              curatedKey === 'other' ? rawOverride : undefined,
            ),
            isInstructional,
          )}
          disabled={
            isSaving ||
            // No-op detection: same curated key, same instructional flag,
            // unchanged description, and (if "other") same raw override.
            (curatedKey === currentCuratedKey &&
              isInstructional === dateEntry?.isInstructionalDay &&
              description === (currentEvent?.description ?? '') &&
              (curatedKey !== 'other' || rawOverride === (currentEvent?.eventType ?? rawOverride)))
          }
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))] hover:opacity-90 disabled:opacity-50"
        >
          {isSaving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  )
}
