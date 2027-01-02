/** An exam page where the dock carries Back (phone and iPad): the page names itself and hands the dock its actions. */
import { useEffect } from 'react'
import { useDockPlace, type DockPlace } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { PageSchoolLine, Tabs, useIsPhone } from '@edforge/ui'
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

/** `held` sizes the head for an iPad as the design draws it: the smaller title, the school right under it. */
export function Title({ title, sub, held }: { title: string; sub: string; held?: boolean }) {
  const phone = useIsPhone()
  // A pushed screen on a phone: the shell draws no section line above the title.
  useEffect(() => {
    if (!phone) return
    const handle = publishPhoneChrome({ chrome: 'pushed', title, hideTabBar: false })
    return () => handle.release()
  }, [phone, title])
  return (
    <div className={phone ? 'mb-4 pt-[calc(var(--safe-top)+8px)]' : 'mb-4'}>
      <h1 className={`large-title m-0 text-text-primary${held ? ' md:touch:text-2xl md:touch:leading-7.5' : ''}`}>{title}</h1>
      <PageSchoolLine className={`[&>button]:mt-2.75${held ? ' md:touch:[&>button]:mt-0' : ''}`} />
      {sub ? <p className={`mb-0 mt-2 text-phone-subhead text-text-secondary${held ? ' leading-5.5' : ''}`}>{sub}</p> : null}
    </div>
  )
}

/** Schedule, Scoring, Results, as tabs in the segmented look: the exam moves itself along, so the stages not open wait, disabled. */
export function Stages({ at, note, words, onScoring, onSchedule }: { at: 'schedule' | 'scoring' | 'results'; note?: string; words: (key: string) => string; onScoring?: () => void; onSchedule?: () => void }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <Tabs
        variant="segmented"
        aria-label={words('stage')}
        value={at}
        onChange={(to) => { if (to === 'scoring') onScoring?.(); if (to === 'schedule') onSchedule?.() }}
        tabs={(['schedule', 'scoring', 'results'] as const).map((id) => ({ id, label: words(id), disabled: id !== at && !(id === 'scoring' && onScoring) && !(id === 'schedule' && onSchedule) }))}
      />
      {note ? <span className="text-phone-footnote text-text-secondary">{note}</span> : null}
    </div>
  )
}
