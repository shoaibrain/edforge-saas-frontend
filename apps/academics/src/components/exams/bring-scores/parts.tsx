/** The drawn pieces of Bring scores in (design `academics-classes-marks-bring`): the question, the ways in, the grid and the rows on the paper. */
import type { ReactNode } from 'react'
import { Check, Sheet, type LucideIcon } from 'lucide-react'
import { Avatar, Button, focusRing } from '@edforge/ui'

export const quiet = 'text-[rgb(var(--text-secondary))]'
const tile = `grid h-8 w-8 flex-none place-items-center rounded-[8px] bg-[rgb(var(--background-tertiary))] ${quiet}`

/** A person's face; the name beside it says who, so it is silent. */
export function Face({ name, size = 'sm' }: { name: string; size?: 'sm' | 'stack' }) {
  return <Avatar name={name} size={size} decorative />
}

export interface QuestionProps {
  id: string
  title: string
  detail?: string
  /** The one student the question is about; several, or a row for nobody, show the sheet's tile. */
  student?: string
  extra?: ReactNode
  options: { id: string; label: string }[]
  answer?: string
  onAnswer: (id: string, option: string) => void
  change: { label: string; onPress: () => void }
}

/** One doubt, asked once; answered, it folds to the answer and "Change". */
export function Question({ id, title, detail, student, extra, options, answer, onAnswer, change }: QuestionProps) {
  const chosen = options.find((o) => o.id === answer)
  const heading = `${id}-q`
  return (
    <section data-question={id} aria-labelledby={heading} className={`mb-3 rounded-[14px] bg-[rgb(var(--background-secondary))] px-4 ${chosen ? 'py-3' : 'py-4'}`}>
      <div className="flex items-start gap-3">
        {chosen ? (
          <span aria-hidden="true" className={tile}><Check className="h-4.5 w-4.5" /></span>
        ) : student ? (
          <Face name={student} size="stack" />
        ) : (
          <span aria-hidden="true" className={tile}><Sheet className="h-4.5 w-4.5" /></span>
        )}
        <div className="min-w-0 flex-1">
          <b id={heading} className="block text-base leading-[1.4] font-semibold tabular-nums">{title}</b>
          {chosen ? (
            <>
              <span className={`text-phone-footnote leading-4.5 ${quiet}`}>{chosen.label}</span>{' '}
              <button type="button" onClick={change.onPress} className={`min-h-7 cursor-pointer rounded-[8px] border-0 bg-transparent px-1.5 text-sm leading-5.5 font-semibold text-[rgb(var(--tint))] ${focusRing}`}>
                {change.label}
              </button>
            </>
          ) : detail ? (
            <span className={`block text-phone-footnote leading-4.5 ${quiet}`}>{detail}</span>
          ) : null}
        </div>
      </div>
      {chosen ? null : (
        <>
          {extra}
          <div role="group" aria-labelledby={heading} className="mt-3 flex flex-wrap gap-2">
            {options.map((o, i) => (
              <Button key={o.id} type="button" variant={i === 0 ? 'gray' : 'plain'} className="min-w-16" onClick={() => onAnswer(id, o.id)}>
                {o.label}
              </Button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

export function Way({ icon: Icon, title, body, onSelect }: { icon: LucideIcon; title: string; body: string; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} className={`mb-2.5 flex w-full cursor-pointer items-center gap-3.5 rounded-[14px] border-0 bg-[rgb(var(--background-secondary))] p-4 text-left text-[rgb(var(--text-primary))] ${focusRing}`}>
      <span aria-hidden="true" className={`grid h-12 w-12 flex-none place-items-center rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] ${quiet}`}>
        <Icon className="h-6.5 w-6.5" />
      </span>
      <span className="min-w-0">
        <b className="block text-base leading-5.5 font-semibold">{title}</b>
        <span className={`block text-phone-footnote leading-4.5 ${quiet}`}>{body}</span>
      </span>
    </button>
  )
}

const cell = 'border-[0.5px] border-solid border-[rgb(var(--separator))] px-2 py-1.25 whitespace-nowrap'
const head = `${cell} bg-[rgb(var(--background-tertiary))] font-semibold ${quiet}`
// Drawn in tertiary ink on the tertiary ground, which is too faint to read; the row's own ink instead.
const rowNumber = `${cell} w-7 bg-[rgb(var(--background-tertiary))] text-end`
const hit = 'data-[hit]:bg-[rgb(var(--state-warning-bg))] data-[hit]:font-semibold data-[hit]:text-[rgb(var(--state-warning-fg))]'

export interface GridRow {
  line: number
  cells: { key: string; text: string; hit?: boolean }[]
}

/** A sheet as a sheet: the file read, or the class's own sheet before one is chosen. The first cell of a row names it. */
export function SheetGrid({ title, rowLabel, columns, rows, more, phone }: { title: string; rowLabel: string; columns: string[]; rows: GridRow[]; more?: string; phone: boolean }) {
  return (
    <figure className={`m-0 overflow-hidden rounded-[var(--radius-md)] bg-[rgb(var(--background-secondary))] text-phone-footnote leading-4.5 ${phone ? 'mb-4' : 'sticky top-19'}`}>
      <figcaption className="flex items-center gap-2 border-b-[0.5px] border-solid border-[rgb(var(--separator))] px-3 py-2.5 font-semibold">
        <Sheet aria-hidden="true" className="h-4.5 w-4.5 flex-none" />
        {title}
      </figcaption>
      <div className={phone ? 'max-h-50 overflow-auto' : 'overflow-x-auto'} tabIndex={0} role="group" aria-label={title}>
        <table className="w-full border-collapse tabular-nums">
          <thead>
            <tr>
              <td className={head}><span className="sr-only">{rowLabel}</span></td>
              {columns.map((c) => (
                <th key={c} scope="col" className={`${head} text-start`}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.line}>
                <td className={rowNumber}>{r.line}</td>
                {r.cells.map((c, i) => (
                  <td key={c.key} role={i === 0 ? 'rowheader' : undefined} data-hit={c.hit || undefined} className={`${cell} ${hit}`}>{c.text}</td>
                ))}
              </tr>
            ))}
            {more ? (
              <tr>
                <td className={rowNumber} />
                <td className={`${cell} text-[rgb(var(--text-tertiary))]`} colSpan={columns.length}>{more}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </figure>
  )
}

/** The rows as they landed, in the sheet's order. */
export function NowOnPaper({ title, rows, more }: { title: string; rows: { id: string; name: string; value: string; left?: boolean }[]; more?: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="ef-display m-0 px-1 text-lg leading-6.5 font-semibold">{title}</h2>
      <ul className="m-0 list-none rounded-[var(--radius-lg)] bg-[rgb(var(--background-secondary))] px-4 py-1 shadow-raised text-phone-subhead leading-5">
        {rows.map((r) => (
          <li key={r.id} className="flex min-h-11 items-center gap-3 border-t-[0.5px] border-solid border-[rgb(var(--separator))] first:border-t-0">
            <Face name={r.name} />
            <span className="min-w-0 flex-1">{r.name}</span>
            <span className={`font-semibold tabular-nums ${r.left ? 'text-[rgb(var(--text-tertiary))]' : ''}`}>{r.value}</span>
          </li>
        ))}
        {more ? <li className={`flex min-h-11 items-center border-t-[0.5px] border-solid border-[rgb(var(--separator))] ${quiet}`}>{more}</li> : null}
      </ul>
    </section>
  )
}
