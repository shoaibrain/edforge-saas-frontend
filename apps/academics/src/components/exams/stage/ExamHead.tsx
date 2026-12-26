/** An exam page where the dock carries Back (phone and iPad): the page names itself and hands the dock its actions. */
import { useEffect } from 'react'
import { useDockPlace, type DockPlace } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { Tabs, useIsPhone } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { publishTrail } from '../../../lib/classroom-title'

/** The breadcrumb as the design draws it, "Exams › the exam", which stands in for a back link. A view within the exam adds its own name. */
export function useExamTrail(examId: string, name: string | undefined, leaf?: string) {
  const { t } = useAcademicsI18n()
  const exams = t('enterScores.exams')
  useEffect(() => {
    if (!name) return
    const exam = { label: name, path: `/academics/exams/${examId}` }
    return publishTrail(`/exams/${examId}`, [{ label: exams, path: '/academics/exams' }, exam, ...(leaf ? [{ label: leaf }] : [])])
  }, [examId, name, leaf, exams])
}

export function ExamDock({ back, jobs, more }: Pick<DockPlace, 'back' | 'jobs' | 'more'>) {
  useDockPlace({ shape: 'record', kind: 'Assessment', back, jobs, more })
  return null
}

export function Title({ title, sub }: { title: string; sub: string }) {
  const phone = useIsPhone()
  // A pushed screen on a phone: the shell draws no section line above the title.
  useEffect(() => {
    if (!phone) return
    const handle = publishPhoneChrome({ chrome: 'pushed', title, hideTabBar: false })
    return () => handle.release()
  }, [phone, title])
  return (
    <div className={phone ? 'mb-4 pt-[calc(var(--safe-top)+8px)]' : 'mb-4'}>
      <h1 className="large-title m-0 text-text-primary">{title}</h1>
      {sub ? <p className="mb-0 mt-2 text-phone-subhead text-text-secondary">{sub}</p> : null}
    </div>
  )
}

/** A section's name as the exam pages draw it. */
export const SECTION_HEADING = "font-display text-lg font-semibold leading-6.5 tracking-normal text-text-primary [font-variation-settings:'wdth'_88]"

/** Schedule, Scoring, Results: the exam moves itself along, so the stages not open wait, disabled. */
export function Stages({ at, note, words, onScoring, onSchedule }: { at: 'schedule' | 'scoring' | 'results'; note?: string; words: (key: string) => string; onScoring?: () => void; onSchedule?: () => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <Tabs
        className="[&_button:disabled]:opacity-100"
        variant="segmented"
        aria-label={words('stage')}
        value={at}
        onChange={(to) => { if (to === at) return; if (to === 'scoring') onScoring?.(); if (to === 'schedule') onSchedule?.() }}
        tabs={(['schedule', 'scoring', 'results'] as const).map((id) => ({ id, label: words(id), disabled: id !== at && !(id === 'scoring' && onScoring) && !(id === 'schedule' && onSchedule) }))}
      />
      {note ? <span className="text-phone-footnote text-text-secondary">{note}</span> : null}
    </div>
  )
}
