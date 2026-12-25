import { PenLine } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { BandAction } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useClassroomGlance } from './useClassroomGlance'
import { useEnterMarks } from './useEnterMarks'

export function EnterMarksAction({ section, schoolId, label }: { section: SectionResponseDto; schoolId: string; label?: string }) {
  const { t } = useAcademicsI18n()
  const glance = useClassroomGlance(section, schoolId)
  const enterMarks = useEnterMarks(section.sectionId, glance)
  return (
    <BandAction tone="neutral" icon={<PenLine className="h-4 w-4" />} onClick={enterMarks}>
      {label ?? t('classrooms.pushed.enterMarks')}
    </BandAction>
  )
}
