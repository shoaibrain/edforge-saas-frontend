/** An exam page where the dock carries Back (phone and iPad): the page names itself and hands the dock its actions. */
import { useEffect } from 'react'
import { useDockPlace, type DockPlace } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { useIsPhone } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { publishTrail } from '../../../lib/classroom-title'

/** The breadcrumb as the design draws it, "Exams › the exam", which stands in for a back link. */
export function useExamTrail(examId: string, name: string | undefined) {
  const { t } = useAcademicsI18n()
  const exams = t('enterScores.exams')
  useEffect(() => {
    if (!name) return
    return publishTrail(`/exams/${examId}`, [{ label: exams, path: '/academics/exams' }, { label: name }])
  }, [examId, name, exams])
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
    <div className="mb-4 [[data-device=phone]_&]:pt-[calc(var(--safe-top)+8px)]">
      <h1 className="large-title m-0 text-text-primary">{title}</h1>
      {sub ? <p className="mb-0 mt-2 text-phone-subhead text-text-secondary">{sub}</p> : null}
    </div>
  )
}
