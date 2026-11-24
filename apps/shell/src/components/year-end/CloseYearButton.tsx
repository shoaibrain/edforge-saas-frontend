/** The Close the year entry on the current year, for a role that can promote students or close enrollments. */
import { useState } from 'react'
import { Flag } from 'lucide-react'
import { useResourcePermissions } from '@edforge/abac'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import type { YearOption } from './PromoteStep'
import { YearEndFlow } from './YearEndFlow'

export interface CloseYearButtonProps {
  schoolId: string
  year: YearOption
  years: readonly YearOption[]
  calendarSystem: string
}

export function CloseYearButton({ schoolId, year, years, calendarSystem }: CloseYearButtonProps) {
  const { t } = useTranslation('settings')
  const grades = useResourcePermissions('grades', schoolId)
  const enrollment = useResourcePermissions('enrollment', schoolId)
  const [open, setOpen] = useState(false)
  if (!grades.edit && !enrollment.edit) return null
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        {t('yearEnd.open')}
      </Button>
      {open && (
        <YearEndFlow
          schoolId={schoolId}
          year={year}
          years={years}
          calendarSystem={calendarSystem}
          canPromote={grades.edit}
          canClose={enrollment.edit}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
