/** The class page when the class itself could not be read: named from the school's class list, which is a read of its own. */
import { useEffect } from 'react'
import { useTranslation } from '@edforge/i18n'
import { ErrorState, MobilePageFrame, PageHead, useIsPhone, useShellTaskBarShown } from '@edforge/ui'
import { publishClassroomCrumb } from '../../../lib/classroom-title'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { usePhoneClasses } from '../../school/classrooms/usePhoneClasses'
import { gradeName } from '../../school/curriculum/labels'
import { ClassHandheldHead, useClassLine } from './ClassPageHead'

export function ClassUnreadable({ sectionId, offline, onRetry }: { sectionId: string; offline: boolean; onRetry: () => void }) {
  const { t } = useTranslation('portal')
  const { t: academics } = useAcademicsI18n()
  const classes = usePhoneClasses({ ownClasses: false })
  const group = classes.sections.find((s) => s.classroomIds.includes(sectionId))
  const listed = useAllSchoolSections(classes.schoolId, classes.yearId || undefined).sections.find((s) => s.sectionId === sectionId)
  const about = useClassLine(listed)
  const phone = useIsPhone()
  const handheld = useShellTaskBarShown()
  const name = group?.grade ? `${gradeName(group.grade, academics)} ${group.letter}`.trim() : ''
  useEffect(() => publishClassroomCrumb(sectionId, name), [sectionId, name])
  const failed = (
    <ErrorState
      title={name ? t('classroom.failedNamed', { name }) : t('classroom.failed')}
      description={offline ? undefined : t('classroom.failedBody')}
      onRetry={onRetry}
    />
  )
  const page = (
    <div className={phone ? 'flex flex-col gap-4' : 'flex min-h-full flex-col gap-4 p-4 lg:p-5 lg:px-8 lg:pt-2'}>
      {handheld ? (
        <ClassHandheldHead name={name} about={about} />
      ) : (
        name && <PageHead title={name} sub={about} className="[&>div]:mt-0 [&>div]:mb-0 [&_h1]:tracking-[-0.005em]" />
      )}
      {failed}
    </div>
  )
  // On a phone the shell's header names the class, with no bar above it.
  return phone ? <MobilePageFrame chrome="root" title={name} className="bg-transparent">{page}</MobilePageFrame> : page
}
