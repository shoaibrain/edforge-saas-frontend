import { useMemo } from 'react'
import { Link } from '@tanstack/react-router'
import { LockedValue, OptionCardGroup, cn, focusRing } from '@edforge/ui'
import type { ClassesData } from './useClassesData'
import type { GradeDraft } from './useGradeDraft'
import { SCHOOL_DAY_HREF, hoursText, useClassesText } from './parts'

/** The shift options as cards, and which of them start first (the sunrise shift). */
export function useShiftCards(data: ClassesData) {
  const { k, n, language } = useClassesText()
  return useMemo(() => {
    const starts = data.shiftOptions.map((o) => o.start).filter((s): s is string => !!s)
    const first = starts.length > 1 ? [...starts].sort()[0] : null
    const early = new Set(data.shiftOptions.filter((o) => first && o.start === first && starts.filter((s) => s === first).length === 1).map((o) => o.bellScheduleId))
    const cards = data.shiftOptions.map((o) => ({
      value: o.bellScheduleId,
      title: o.name,
      hint: [
        hoursText(o.start, o.end, language),
        o.isDefault ? k('shift.everyOther') : k('shift.grades', { count: o.gradeLevels.length, n: n(o.gradeLevels.length) }),
      ]
        .filter(Boolean)
        .join(' · '),
    }))
    return { cards, early }
  }, [data.shiftOptions, k, n, language])
}

export function ShiftChoice({ data, draft }: { data: ClassesData; draft: GradeDraft }) {
  const { k } = useClassesText()
  const { cards } = useShiftCards(data)
  const toDay = (
    <Link to={SCHOOL_DAY_HREF} className={cn('font-semibold text-[rgb(var(--tint-ink))] underline-offset-2 hover:underline', focusRing)}>
      {k('shift.openDay')}
    </Link>
  )
  if (data.shiftOptions.length < 2) {
    return (
      <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
        {data.shiftOptions[0] ? k('shift.oneBell', { name: data.shiftOptions[0].name }) : k('shift.noBell')} {toDay}
      </p>
    )
  }
  if (!draft.canEditShift) {
    return <LockedValue label={k('form.shiftStep')} value={draft.shift?.name ?? '—'} reason={k('shift.locked')} />
  }
  return (
    <div className="flex flex-col gap-2">
      <OptionCardGroup label={k('form.shiftStep')} options={cards} value={draft.shiftId} onChange={draft.setShiftId} accent="teal" className="grid-cols-1 sm:grid-cols-2" />
      <p className="m-0 text-xs text-[rgb(var(--text-tertiary))]">
        {k('shift.note')} {toDay}
      </p>
    </div>
  )
}
