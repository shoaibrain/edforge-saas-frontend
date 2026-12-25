/** An exam page where the dock carries Back (phone and iPad): the page names itself and hands the dock its actions. */
import { useDockPlace, type DockPlace } from '@edforge/config/dock-place'
import { Segmented } from '@edforge/ui'

export function ExamDock({ back, jobs, more }: Pick<DockPlace, 'back' | 'jobs' | 'more'>) {
  useDockPlace({ shape: 'record', kind: 'Assessment', back, jobs, more })
  return null
}

export function Title({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-4">
      <h1 className="large-title m-0 text-text-primary">{title}</h1>
      {sub ? <p className="mb-0 mt-2 text-phone-subhead text-text-secondary">{sub}</p> : null}
    </div>
  )
}

/** Schedule, Scoring, Results: the exam moves itself along, so the stages not open wait, disabled. */
export function Stages({ at, note, words, onScoring }: { at: 'schedule' | 'scoring' | 'results'; note?: string; words: (key: string) => string; onScoring?: () => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <Segmented
        aria-label={words('stage')}
        value={at}
        onChange={(to) => { if (to === 'scoring') onScoring?.() }}
        options={(['schedule', 'scoring', 'results'] as const).map((value) => ({ value, label: words(value), disabled: value !== at && !(value === 'scoring' && onScoring) }))}
      />
      {note ? <span className="text-phone-footnote text-text-secondary">{note}</span> : null}
    </div>
  )
}
