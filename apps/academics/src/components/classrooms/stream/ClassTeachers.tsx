/** Beside the stream: who teaches the class what, or its one class teacher when no subject classes are kept. */

import { useTranslation } from '@edforge/i18n'
import { Avatar } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { usePhoneClasses } from '../../school/classrooms/usePhoneClasses'
import { classTeachers } from './teacherRows'
import { railHeading } from './rail'

export function ClassTeachers({ section }: { section: SectionResponseDto }) {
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
        <div className="overflow-hidden rounded-xl bg-[rgb(var(--background-secondary))]">
          {lines.map((line) => (
            <div key={line.key} className="flex min-h-14 items-center gap-3 border-t-[0.5px] border-[rgb(var(--separator))] px-4 py-2 first:border-t-0">
              <Avatar size="sm" name={line.teacher} decorative />
              <span className="min-w-0 flex-1">
                <span className="block text-phone-subhead leading-5 font-semibold text-[rgb(var(--text-primary))]">{line.subject}</span>
                <span className="block text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">
                  {line.homeroom ? t('classroom.homeroomTeacher', { name: line.teacher }) : line.teacher}
                </span>
              </span>
              {line.periods > 0 && <span className="text-sm leading-5.5 whitespace-nowrap tabular-nums text-[rgb(var(--text-secondary))]">{line.periods}</span>}
            </div>
          ))}
        </div>
      ) : section.primaryTeacherName ? (
        <div className="flex items-center gap-3">
          <Avatar size="sm" name={section.primaryTeacherName} decorative />
          <span className="text-phone-subhead leading-5 font-semibold">{section.primaryTeacherName}</span>
        </div>
      ) : (
        <p className="m-0 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{t('classroom.noTeacher')}</p>
      )}
    </section>
  )
}
