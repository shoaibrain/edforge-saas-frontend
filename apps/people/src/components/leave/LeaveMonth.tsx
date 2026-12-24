/** The Leave place's month: who is away or asking on each day, or the same leave as a list, for everyone or one department. */
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { Check, ChevronDown } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate, weekdayName } from '@edforge/date-utils'
import { EmptyLine, QueueMonth, QueueMonthNav, Segmented, cn, focusRing, focusRingInset } from '@edforge/ui'
import { covers, dayOrder, leaveGroups, monthLabel, monthName, monthWeeks, schoolMonthOf, shiftMonth, weekdayOf, type Closures, type LeaveRow, type LeaveSearch, type SchoolMonth } from '../../lib/people'
import { LeaveByWeek } from './LeaveLists'

const EVERYONE = ''

export interface LeaveMonthProps {
  month: SchoolMonth
  today: string
  rows: readonly LeaveRow[]
  schoolDays: readonly number[]
  closures: Closures
  /** False when the school's holidays could not be read. */
  closuresKnown: boolean
}

/** The month as a grid, with the line under it that says how to read it. */
export function LeaveGrid({ month, today, rows, schoolDays, closures, closuresKnown }: LeaveMonthProps) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const language = i18n.language
  const label = localDigits(monthLabel(month, language?.startsWith('ne') ? 'ne' : 'en'), language)
  const ordered = dayOrder(rows)
  return (
    <QueueMonth
      label={label}
      weekdays={[0, 1, 2, 3, 4, 5, 6].map((d) => weekdayName(d, language, 'short'))}
      days={monthWeeks(month, schoolDays, today, closures)
        .flat()
        .map((d) => ({
          key: d.day,
          day: d.num,
          label: `${weekdayName(weekdayOf(d.day), language)}, ${format(d.day, 'monthDay')}`,
          outside: !d.inMonth,
          today: d.today,
          closed: d.closed ? (d.closed.name ? t('leaveBoard.closedNamed', { name: d.closed.name }) : t('leaveBoard.closed')) : undefined,
          items: ordered
            .filter((r) => covers(r.leave, d.day))
            .map((r) => {
              const first = r.leave.staffName.split(' ')[0]!
              return { id: r.leave.leaveId, asking: r.state === 'wait', label: r.state === 'wait' ? t('leaveBoard.asks', { name: first }) : first }
            }),
        }))}
      footnote={t(closuresKnown ? 'leaveBoard.key' : 'leaveBoard.keyNoHolidays')}
    />
  )
}

function Departments({ choices, value, onChange }: { choices: ReadonlyArray<{ value: string; label: string }>; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation('people')
  const options = [{ value: EVERYONE, label: t('leaveBoard.everyone') }, ...choices]
  const shown = options.find((o) => o.value === value) ?? options[0]!
  return (
    <Listbox value={shown.value} onChange={onChange}>
      <ListboxButton
        aria-label={t('leaveBoard.whoShown', { who: shown.label })}
        className={cn('inline-flex min-h-9 items-center gap-1 rounded-full border-0 bg-[rgb(var(--background-secondary))] px-3.5 text-sm font-medium text-[rgb(var(--text-primary))]', focusRing)}
      >
        <span className="max-w-36 truncate">{shown.label}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4" />
      </ListboxButton>
      <ListboxOptions anchor="bottom end" className="z-50 max-h-72 w-max min-w-[var(--button-width)] overflow-auto rounded-2xl bg-background-elevated p-1.5 shadow-popover [--anchor-gap:4px] focus:outline-none">
        {options.map((o) => (
          <ListboxOption key={o.value || '_all'} value={o.value} className={cn('flex cursor-pointer items-center gap-2 rounded-[10px] py-2 pe-3 ps-1.5 text-sm text-text-primary data-[focus]:bg-background-tertiary', focusRingInset)}>
            {({ selected }) => (
              <>
                <Check className={cn('h-4 w-4', selected ? 'text-tint-ink' : 'invisible')} aria-hidden="true" />
                <span className="flex-1">{o.label}</span>
              </>
            )}
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  )
}

export function LeaveMonth({ departments, dept, view, set, photoOf, ...props }: LeaveMonthProps & {
  departments: ReadonlyArray<{ value: string; label: string }>
  dept: string | undefined
  view: LeaveSearch['view']
  set: (patch: Partial<LeaveSearch>) => void
  photoOf: (staffId: string) => string | null | undefined
}) {
  const { t, i18n } = useTranslation('people')
  const { month, today, rows } = props
  const locale = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const nameOf = (day: string) => monthName(schoolMonthOf(day, month.kind), locale)
  const thisMonth = schoolMonthOf(today, month.kind).from
  const go = (day: string) => set({ month: schoolMonthOf(day, month.kind).from === thisMonth ? undefined : day })
  const before = shiftMonth(month, -1)
  const after = shiftMonth(month, 1)
  const groups = view === 'list' ? leaveGroups(rows, month, today) : []
  return (
    <>
      <QueueMonthNav
        title={localDigits(monthLabel(month, locale), i18n.language)}
        previous={{ label: nameOf(before), onPress: () => go(before) }}
        next={{ label: nameOf(after), onPress: () => go(after) }}
        today={{ label: t('leaveBoard.today'), onPress: () => set({ month: undefined }) }}
        end={
          <>
            {departments.length > 0 && <Departments choices={departments} value={dept ?? EVERYONE} onChange={(v) => set({ dept: v || undefined })} />}
            <Segmented
              fit
              aria-label={t('leaveBoard.view')}
              value={view ?? 'month'}
              onChange={(v) => set({ view: v === 'list' ? 'list' : undefined })}
              options={[{ value: 'month', label: t('leaveBoard.viewMonth') }, { value: 'list', label: t('leaveBoard.viewList') }]}
            />
          </>
        }
      />
      {view !== 'list' ? (
        <LeaveGrid {...props} />
      ) : groups.length > 0 ? (
        <LeaveByWeek groups={groups} month={monthName(month, locale)} photoOf={photoOf} />
      ) : (
        <EmptyLine>{t('leaveBoard.noneInMonth', { month: monthName(month, locale) })}</EmptyLine>
      )}
    </>
  )
}
