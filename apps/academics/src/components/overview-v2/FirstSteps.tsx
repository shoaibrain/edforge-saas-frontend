/**
 * A school with a year and no classes yet (design academics/overview, empty):
 * how many of the three first steps are done, and the next one as a card.
 * "See all steps" lays out the ones left here; "Not now" puts the card away
 * until the page is opened again.
 */
import { useState } from 'react'
import { Award, Presentation, Users } from 'lucide-react'
import { Button } from '@edforge/ui'
import { useWords } from './words'

interface Props {
  /** Undefined until it is read, and the count stays off the page. */
  students: boolean | undefined
  exam: boolean | undefined
  onAddClasses: () => void
}

export function FirstSteps({ students, exam, onAddClasses }: Props) {
  const w = useWords()
  const [all, setAll] = useState(false)
  const [later, setLater] = useState(false)
  const steps = [
    { key: 'classes', title: w.t('steps.classes', 'Add your classes'), line: w.t('steps.classesLine', 'Grades, sections and homeroom teachers. Unlocks attendance and timetables. About {{time}} minutes.', { time: w.num(10) }), Icon: Presentation, done: false },
    { key: 'students', title: w.t('steps.students', 'Bring in students'), line: w.t('steps.studentsLine', 'Import a spreadsheet or admit one at a time.'), Icon: Users, done: students },
    { key: 'exam', title: w.t('steps.exam', 'Plan your first exam'), line: w.t('steps.examLine', 'After classes and courses are in.'), Icon: Award, done: exam },
  ]
  const known = students !== undefined && exam !== undefined
  const left = steps.filter((s) => !s.done)
  const shown = all ? left : later ? [] : left.slice(0, 1)
  return (
    <>
      <p className="mb-4 mt-0 text-sm leading-5.5 tabular-nums text-text-secondary">
        {known && w.t('steps.done', '{{n}} of {{of}} done', { n: w.num(steps.filter((s) => s.done).length), of: w.num(3) })}
        {!all && (
          <>
            {known && ' · '}
            <a href="#first-steps" className="text-tint underline" onClick={(e) => { e.preventDefault(); setAll(true) }}>{w.t('steps.seeAll', 'See all steps')}</a>
          </>
        )}
      </p>
      <div id="first-steps" className="flex max-w-180 flex-col gap-3">
        {shown.map(({ key, title, line, Icon }) => (
          <section key={key} aria-label={title} className="flex items-center gap-4 rounded-2xl bg-background-secondary p-5 shadow-raised max-md:flex-col max-md:items-stretch">
            <div className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 max-md:gap-y-3">
              <span aria-hidden="true" className="row-span-2 grid size-12 flex-none place-items-center rounded-xl bg-background-tertiary text-text-secondary max-md:row-span-1">
                <Icon className="size-6.5" />
              </span>
              <b className="block self-end text-base font-semibold leading-6 max-md:self-center">{title}</b>
              <p className="m-0 mt-1 self-start text-phone-footnote leading-4.5 text-text-secondary max-md:col-span-2 max-md:mt-0">{line}</p>
            </div>
            {key === 'classes' && (
              <div className="flex gap-2 max-md:flex-col">
                <Button variant="filled" className="max-md:h-11 max-md:text-base" onClick={onAddClasses}>{w.t('steps.add', 'Add classes')}</Button>
                {!all && <Button variant="plain" className="max-md:h-11 max-md:text-base" onClick={() => setLater(true)}>{w.t('steps.later', 'Not now')}</Button>}
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
