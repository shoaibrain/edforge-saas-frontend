/**
 * Where a shift card or "Add shift" lands (`?shift=<id>` or `?shift=new`)
 * until the shift form (SET-B6) takes this place: it sends to the existing
 * Periods and bells editor for that bell.
 */
import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { InlineAlert, buttonVariants, cn, focusRing, type MobilePageBack } from '@edforge/ui'
import { SettingsFrame } from '@/components/settings/SettingsShared'
import type { DayData } from './useDayData'
import { NEW_SHIFT } from './search'
import { DAY_ROUTE, useDayText } from './parts'

const PERIODS = '/academics/setup/periods'

export function ShiftPlaceholder({ data, shift, back, phone }: { data: DayData; shift: string; back: MobilePageBack; phone: boolean }) {
  const { k } = useDayText()
  const bell = shift === NEW_SHIFT ? null : data.bells.find((b) => b.bellScheduleId === shift)
  const title = bell ? k('form.editTitle', { name: bell.bellScheduleName }) : k('form.newTitle')
  return (
    <SettingsFrame title={title} width="narrow" back={back}>
      {!phone && (
        <Link to={DAY_ROUTE} className={cn('inline-flex min-h-11 items-center gap-1 self-start font-semibold text-[rgb(var(--tint-ink))]', focusRing)}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {k('form.back')}
        </Link>
      )}
      {shift !== NEW_SHIFT && !bell ? (
        <InlineAlert variant="info">{k('form.missing')}</InlineAlert>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('form.body')}</p>
          <Link
            to={PERIODS}
            search={(bell ? { set: `bell:${bell.bellScheduleId}` } : {}) as never}
            className={cn(buttonVariants({ variant: 'secondary' }), 'min-h-11')}
          >
            {k('form.open')}
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      )}
    </SettingsFrame>
  )
}
