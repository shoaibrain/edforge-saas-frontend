/**
 * The routine as the school will pin it up (AC-13): a printed paper in warm
 * ink, light in either theme. One row per exam day, one column per grade,
 * the subject each grade sits that day in its cell.
 */
export interface RoutineDay {
  date: string
  label: string
  weekday: string
}

export interface RoutinePaperProps {
  school: string
  title: string
  dateLabel: string
  days: readonly RoutineDay[]
  grades: readonly { code: string; label: string }[]
  cell: (date: string, grade: string) => string
  /** Under the paper: which grades are drawn when not all fit. */
  note?: string
}

export function RoutinePaper({ school, title, dateLabel, days, grades, cell, note }: RoutinePaperProps) {
  return (
    <div className="flex flex-col gap-3">
      <div data-routine-paper="" className="ef-look-light overflow-x-auto rounded-md bg-background-secondary px-8 py-7 text-xs leading-[1.0625rem] text-text-primary shadow-popover">
        <div className="mb-2.5 text-center">
          <div className="text-sm font-bold">{school}</div>
          <div>{title}</div>
        </div>
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr>
              <th scope="col" className="border-b border-separator px-1 py-1.5 text-left font-semibold text-text-secondary">{dateLabel}</th>
              {grades.map((g) => (
                <th key={g.code} scope="col" className="border-b border-separator px-1 py-1.5 text-left font-semibold text-text-secondary">{g.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row" className="whitespace-nowrap border-b border-separator px-1 py-1.5 text-left font-normal">
                  {d.label} <span className="text-text-secondary">{d.weekday}</span>
                </th>
                {grades.map((g) => (
                  <td key={g.code} className="border-b border-separator px-1 py-1.5">{cell(d.date, g.code)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note && <p className="m-0 text-xs leading-4 text-text-tertiary">{note}</p>}
    </div>
  )
}
