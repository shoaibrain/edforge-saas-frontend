/**
 * A v2 place's title and its one line under it (kit/shell.css .ph), drawn by
 * the page until the frame's top bar draws it. On a phone the bar already
 * draws the title and the school, so the page adds only its line.
 */
import type { ReactNode } from 'react'
import { cn, useIsPhone } from '@edforge/ui'
import { InstallRow } from '@/components/layout/InstallRow'
import { SchoolLine } from '@/components/layout/SchoolLine'
import { useSchoolChoices } from '../../hooks/useSchoolChoices'
import { useTouchWide } from '@/hooks/useTouchWide'

/**
 * `today`: this is Today, where the ask to add EdForge to the Home Screen sits.
 * `money`: a money page, drawn with the large title and its 15px line on an iPad too (kit Finance .f-lt, .f-sub).
 */
export function PageTitle({ title, line, today, money }: { title: ReactNode; line?: ReactNode; today?: boolean; money?: boolean }) {
  const ask = today ? <InstallRow className="mb-5" /> : null
  const phone = useIsPhone()
  const tablet = useTouchWide()
  const { schools, isLoading } = useSchoolChoices()
  // With one school no school line stands above, so the line takes its own space (kit .lsub under .ltitle).
  const alone = !isLoading && schools.length < 2
  if (phone) {
    return (
      <>
        {line && <p className={cn('text-phone-subhead text-text-secondary', money ? 'leading-5' : 'leading-5.5', alone ? 'mb-4 mt-2.5' : 'mb-3 mt-0')}>{line}</p>}
        {ask}
      </>
    )
  }
  return (
    <>
      <div className={cn('pb-5 pt-2', money && 'touch:pb-3.5 touch:pt-1')}>
        <h1
          className={cn(
            /* allow-arbitrary-spacing: the page title until the frame's top bar draws it, kit/shell.css .ph h1 (30px; 24px on iPad) */
            'ef-display m-0 text-[30px] leading-9',
            money ? 'touch:tracking-[-0.02em]' : 'touch:text-2xl touch:leading-7.5',
          )}
        >
          {title}
        </h1>
        {tablet && <SchoolLine />}
        {line && <p className={cn('mb-0 mt-1 text-sm leading-5 text-text-secondary', money && 'touch:text-phone-subhead')}>{line}</p>}
      </div>
      {ask}
    </>
  )
}
