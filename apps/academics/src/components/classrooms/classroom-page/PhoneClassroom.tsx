/**
 * A classroom on a phone (#717 spec §5.3, C10).
 *
 * - With a step open (?mode=: take attendance, record marks, finalize, add
 *   students, roll numbers, roster PDF, close), the step owns the screen: no
 *   header, cover, banner or tab strip. The attendance step brings its own
 *   frame; the others sit on the grouped page background.
 * - ?tab=classwork|people|progress pushes that section with "‹ {class}".
 * - Otherwise the classroom is its pushed screen (PushedClassroom, board
 *   D7), held either way.
 */
import type { ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { MobilePageFrame } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle } from '../../../lib/classroom-title'
import { PushedClassroom } from './PushedClassroom'

export type PhoneClassroomTab = 'classwork' | 'people' | 'progress'

export interface PhoneClassroomProps {
  section: SectionResponseDto
  schoolId: string
  closed: boolean
  canReopen: boolean
  /** The open step (?mode=), if any. */
  mode?: string
  /** The pushed section (?tab=), if any. */
  tab: PhoneClassroomTab | null
  /** The step or the pushed section, rendered by the page. */
  content: ReactNode
  trailing?: ReactNode
}

export function PhoneClassroom({ section, schoolId, closed, canReopen, mode, tab, content, trailing }: PhoneClassroomProps) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const title = classroomTitle(section)
  const go = (search: Record<string, unknown>) => navigate({ search: search as never })

  if (mode) {
    return mode === 'attendance' ? <>{content}</> : <div className="min-h-full bg-[rgb(var(--background-primary))] px-4 pb-8 pt-3">{content}</div>
  }

  if (tab) {
    return (
      <MobilePageFrame title={t(`classrooms.tabs.${tab}`)} back={{ label: title, onPress: () => go({ tab: undefined }) }}>
        {content}
      </MobilePageFrame>
    )
  }

  return <PushedClassroom section={section} schoolId={schoolId} closed={closed} canReopen={canReopen} trailing={trailing} />
}
