/** Today on a closed day, so a teacher or a student doesn't get a blank page. */
import { Presentation } from 'lucide-react'
import { OverviewTask } from '@edforge/ui'
import { useSaid } from './said'

export function NoSchool() {
  const { said } = useSaid()
  return (
    <OverviewTask
      eyebrow={<><span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-md bg-area-academics-soft text-area-academics-ink [&>svg]:h-3.5 [&>svg]:w-3.5"><Presentation /></span>{said('Your day')}</>}
      title={said('No school today')}
      line="There are no classes today."
    />
  )
}
