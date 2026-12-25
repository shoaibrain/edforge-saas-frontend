/** Beside the stream: who teaches the class what, or its one class teacher when no subject classes are kept. */

import { ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Avatar } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePhoneClasses } from '../../school/classrooms/usePhoneClasses'
import { classTeachers } from './classTeachers'
import { railHeading, railMore } from './rail'

export function ClassTeachers({ section, onClasswork }: { section: SectionResponseDto; onClasswork: () => void }) {
  const { t } = useTranslation('portal')
  const classes = usePhoneClasses({ ownClasses: false })
  const group = classes.sections.find((s) => s.classroomIds.includes(section.sectionId))
  const lines = group ? classTeachers(classes.rows, group.classroomIds, section.primaryTeacherId) : []
  const title = lines.length > 0 ? t('classroom.teachers') : t('classroom.teacher')

  return (
    <section aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={railHeading}>{title}</h2>
        {lines.length > 0 && <span className="text-xs leading-4 text-[rgb(var(--text-secondary))]">{t('classroom.periodsAWeek')}</span>}
      </div>
      {lines.length > 0 ? (
        <ul className="m-0 list-none divide-y divide-[rgb(var(--separator))] rounded-xl bg-[rgb(var(--background-secondary))] p-0">
          {lines.map((line) => (
            <li key={line.key} className="flex items-center gap-3 px-4 py-2.5">
              <Avatar size="sm" name={line.teacher} decorative />
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">{line.subject}</span>
                <span className="block text-phone-footnote text-[rgb(var(--text-secondary))]">
                  {line.homeroom ? t('classroom.homeroomTeacher', { name: line.teacher }) : line.teacher}
                </span>
              </span>
              {line.periods > 0 && <span className="text-phone-subhead tabular-nums text-[rgb(var(--text-secondary))]">{line.periods}</span>}
            </li>
          ))}
        </ul>
      ) : section.primaryTeacherName ? (
        <div className="flex items-center gap-3">
          <Avatar size="sm" name={section.primaryTeacherName} decorative />
          <span className="text-phone-subhead font-semibold">{section.primaryTeacherName}</span>
        </div>
      ) : (
        <p className="m-0 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('classroom.noTeacher')}</p>
      )}
      <button type="button" className={railMore} onClick={onClasswork}>
        {t('classroom.classwork')}
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </section>
  )
}
