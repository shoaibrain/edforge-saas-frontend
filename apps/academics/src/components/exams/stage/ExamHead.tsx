/** An exam page where the dock carries Back (phone and iPad): the page names itself and hands the dock its actions. */
import { useDockPlace, type DockPlace } from '@edforge/config/dock-place'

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
