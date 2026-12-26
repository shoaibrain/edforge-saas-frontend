/**
 * The classroom page's stream view for staff: the stream, the composer for
 * whoever may post, and beside it the students and the class teacher.
 */

import { useNavigate } from '@tanstack/react-router'
import { useContext } from 'react'
import { ChevronRight } from 'lucide-react'
import { ABACContext } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'
import { useTranslation } from '@edforge/i18n'
import { Avatar, StreamComposer } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useSectionRoster } from '../../../hooks/useSections'
import { ClassStream } from './ClassStream'
import { usePostKinds } from './usePostKinds'
import { useStaffScoreCards } from './useScoreCards'

const heading = 'ef-display m-0 mb-3 text-lg leading-6.5 font-semibold'
const more = 'mt-3 inline-flex min-h-8 cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-semibold text-[rgb(var(--tint-ink))]'

export function ClassroomStreamView({ section, schoolId, closed }: { section: SectionResponseDto; schoolId: string; closed: boolean }) {
  const { t } = useTranslation('portal')
  const navigate = useNavigate()
  const user = useContext(ABACContext)?.user
  const kinds = usePostKinds(section)
  const open = (tab: 'people' | 'classwork') => navigate({ search: { tab } as never })
  const compose = () => navigate({ search: { mode: 'post' } as never })
  const rosterOn = useFeature('acadClassroomStream')
  const roster = useSectionRoster({ sectionId: section.sectionId, schoolId, enabled: rosterOn })
  const students = roster.data?.students ?? []
  const scores = useStaffScoreCards(section, schoolId)

  return (
    <div className="grid items-start gap-7 md:grid-cols-[minmax(0,1fr)_288px] lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10">
      <ClassStream
        schoolId={schoolId}
        sectionId={section.sectionId}
        extras={scores}
        teacher={{ teacherName: section.primaryTeacherName, courseName: section.courseName ?? '' }}
        composer={
          !closed && kinds.length > 0 ? (
            <StreamComposer author={{ name: user?.name ?? '' }} prompt={t('classroom.tell', { name: section.sectionName ?? section.courseName })} onCompose={compose} />
          ) : undefined
        }
      />
      <aside className="flex flex-col gap-7" aria-label={t('classroom.about')}>
        <section aria-label={t('classroom.students', { count: section.currentEnrollment })}>
          <h2 className={heading}>{t('classroom.students', { count: section.currentEnrollment })}</h2>
          <ul className="m-0 grid list-none grid-cols-6 justify-items-center gap-x-1.5 gap-y-2 p-0">
            {students.map((s) => (
              <li key={s.studentId}>
                <Avatar size="sm" name={s.studentName} />
              </li>
            ))}
          </ul>
          <button type="button" className={more} onClick={() => open('people')}>
            {t('classroom.classList')}
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </section>
        <section aria-label={t('classroom.teacher')}>
          <h2 className={heading}>{t('classroom.teacher')}</h2>
          {section.primaryTeacherName ? (
            <div className="flex items-center gap-3">
              <Avatar size="sm" name={section.primaryTeacherName} decorative />
              <span className="text-phone-subhead font-semibold">{section.primaryTeacherName}</span>
            </div>
          ) : (
            <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('classroom.noTeacher')}</p>
          )}
          <button type="button" className={more} onClick={() => open('classwork')}>
            {t('classroom.classwork')}
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </section>
      </aside>
    </div>
  )
}
