import type { ReactNode } from 'react'
import type { register } from './register'

const cellPad = 'border-t-[0.5px] border-separator p-0 text-left'
const head = 'px-4 py-2.5 text-left text-phone-footnote font-semibold text-text-secondary'

export function Register({ data, mine, fresh, onOpen }: { data: ReturnType<typeof register>; mine: boolean; fresh: ReactNode; onOpen: (sectionId: string) => void }) {
  const number = (n: number) => n.toLocaleString('en-US')
  const share = data.total ? Math.round((data.answered / data.total) * 100) : 0
  return (
    <div>
      <p className={/* allow-arbitrary-spacing: the answer sentence, 28px off the phone (forms/responses .fmr-lead) */ 'ef-display m-0 text-2xl leading-7.5 font-[650] text-text-primary md:text-[28px] md:leading-8'}>
        {mine ? `${number(data.answered)} of ${number(data.total)} families in your classes have answered.` : `${number(data.answered)} of ${number(data.total)} families have answered (${share}%).`}
        {!mine && data.behind && <span className="font-sans text-base leading-7.5 font-normal tracking-normal text-text-secondary md:leading-8"> {`${data.behind.name} is furthest behind, at ${data.behind.done} of ${data.behind.total}.`}</span>}
      </p>
      {fresh}
      <div className="mt-3 overflow-hidden rounded-2xl bg-background-secondary">
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={head}>Grade</th>
              {data.columns.map((c) => (
                <th key={c} scope="col" className={head}>{c || 'Answered'}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.grade}>
                <th scope="row" className={`${cellPad} px-2.5 text-sm leading-[1.55] font-semibold whitespace-nowrap md:w-30 md:px-4`}>{row.label}</th>
                {data.columns.map((column) => {
                  const cell = row.byRoom.get(column)
                  if (!cell) {
                    return (
                      <td key={column} className={`${cellPad} text-text-tertiary`}>
                        <span className="block px-4 text-phone-footnote">No class</span>
                      </td>
                    )
                  }
                  const low = cell.done / cell.total < 0.6
                  return (
                    <td key={column} className={cellPad}>
                      <a
                        href={`#${cell.sectionId}`}
                        onClick={(e) => {
                          e.preventDefault()
                          onOpen(cell.sectionId)
                        }} aria-label={`${cell.name}: ${cell.done} of ${cell.total} answered`} className="flex min-h-12 flex-col justify-center px-2.5 py-1 text-text-primary no-underline md:px-4">
                        <b className="text-phone-subhead font-medium">{`${cell.done}/${cell.total}`}</b>
                        {low && <small className="text-xs leading-4 font-semibold text-state-warning-fg">{`${cell.total - cell.done} not yet`}</small>}
                      </a>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mx-4 mt-1.5 mb-0 text-xs leading-4 text-text-tertiary">Each class shows families answered of students in it. Open a class to see its faces.</p>
    </div>
  )
}
