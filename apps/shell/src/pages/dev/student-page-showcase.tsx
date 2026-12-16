import { HouseholdTree, RadarChart, SectionCard, TermCalendar, type TermDay, type TermDayState } from '@edforge/ui'

const subjects = [
  { id: 'eng', label: 'English', value: 82, compare: 71 },
  { id: 'nep', label: 'Nepali', value: 74, compare: 76 },
  { id: 'math', label: 'Maths', value: 91, compare: 68 },
  { id: 'sci', label: 'Science', value: 77, compare: 70 },
  { id: 'soc', label: 'Social', value: 63, compare: 72 },
  { id: 'comp', label: 'Computer', value: 88, compare: 80 },
]

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const MISSED = new Set(['2-1', '5-3', '9-0', '9-1'])
const weeks: TermDay[][] = Array.from({ length: 12 }, (_, w) =>
  DAYS.map((d, i): TermDay => {
    const key = `${w}-${i}`
    const state: TermDayState = w === 6 ? 'closed' : w > 10 || (w === 10 && i > 2) ? 'upcoming' : MISSED.has(key) ? 'absent' : key === '4-4' ? 'late' : 'present'
    return { date: key, state, label: `Week ${w + 1} ${d}: ${state}`, isToday: w === 10 && i === 2 }
  }),
)

/** Development-only preview of the student page's shared pieces (fake data). */
export function StudentPageShowcase() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard title="Marks" footer={<a className="inline-flex min-h-11 items-center text-sm font-medium text-[rgb(var(--tint-ink))]" href="#results">View in Results</a>}>
        <RadarChart subjects={subjects} valueLabel="Aarav" compareLabel="Class average" summary="Aarav is strongest in Maths, 23 points above the class." />
      </SectionCard>
      <SectionCard title="Marks, 10 subjects">
        <RadarChart
          subjects={[...subjects, { id: 'hpe', label: 'Health', value: 70, compare: 74 }, { id: 'art', label: 'Art', value: 95, compare: 81 }, { id: 'opt', label: 'Opt. Maths', value: 58, compare: 61 }, { id: 'moral', label: 'Moral', value: 80, compare: 79 }]}
          valueLabel="Aarav"
          compareLabel="Class average"
          summary="Ten subjects read better as a ranked list."
        />
      </SectionCard>
      <SectionCard title="Family" footer={<a className="inline-flex min-h-11 items-center text-sm font-medium text-[rgb(var(--tint-ink))]" href="#families">View in Families</a>}>
        <HouseholdTree
          guardians={[
            { id: 'm', name: 'Sita Sharma', caption: 'Mother', roles: ['main'] },
            { id: 'f', name: 'Ram Sharma', caption: 'Father', roles: ['pays'] },
          ]}
          children={[
            { id: 'a', name: 'Aarav Sharma', caption: 'Class 5 A', current: true },
            { id: 'b', name: 'Anya Sharma', caption: 'Class 2 B' },
          ]}
          roleLabels={{ main: 'Main contact', pays: 'Pays fees' }}
          summary="Call Sita first. Ram pays the fees."
        />
      </SectionCard>
      <SectionCard title="Family, one guardian, five children">
        <HouseholdTree
          guardians={[{ id: 'g', name: 'Maya Thapa', caption: 'Grandmother', roles: ['main', 'pays'] }]}
          children={['Bikash Thapa', 'Sabina Thapa', 'Rojina Thapa', 'Kiran Thapa', 'Nabin Thapa'].map((name, i) => ({ id: String(i), name, current: i === 3 }))}
          roleLabels={{ main: 'Main contact', pays: 'Pays fees' }}
          moreLabel={(n) => `${n} more`}
          summary="Maya is the only contact and pays the fees."
        />
      </SectionCard>
      <SectionCard title="Attendance this term" className="lg:col-span-2" footer={<a className="inline-flex min-h-11 items-center text-sm font-medium text-[rgb(var(--tint-ink))]" href="#attendance">View in Attendance</a>}>
        <TermCalendar
          weeks={weeks}
          dayLabels={DAYS}
          weekLabel={(i) => `W${i + 1}`}
          weekHeading="Week"
          legend={{ present: 'Present', late: 'Late', absent: 'Absent', closed: 'School closed', upcoming: 'To come' }}
          summary="Missed 4 days this term, 2 of them in week 10."
        />
      </SectionCard>
    </div>
  )
}
