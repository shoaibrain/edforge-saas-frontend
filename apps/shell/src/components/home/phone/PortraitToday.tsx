/**
 * Today on an upright phone (#756 §6.1, boards T1 to T5). A root screen titled
 * "Today", like every root screen: no date line and no school switcher (SH-2).
 * Then the role's swipeable card set, "Needs you" one line each (T-4), and the
 * role's day list. Every figure comes from the role's Today hooks
 * (`components/today/useTodayContent`), the same ones the wide band reads.
 * A phone on its side keeps the Today homes it had (PhoneToday).
 */
import { MobilePageFrame, OfflineBanner } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import type { PhonePersona } from '../../../lib/phone-persona'
import { useAccountantToday, useLeaderToday, useTeacherToday, type TodayContent } from '../../today/useTodayContent'
import { DayList, NeedsYou } from './TodayLists'
import { TodayDeck } from './TodayDeck'

function TodayBody({ cards, settled, needs, day, abilities }: Omit<TodayContent, 'needsComplete'>) {
  return (
    <>
      <TodayDeck cards={cards} settled={settled} abilities={abilities} />
      <NeedsYou rows={needs} />
      {day && <DayList title={day.title} items={day.items} />}
    </>
  )
}

/** The principal and the admin (T1, T2). */
function LeaderToday({ persona, schoolId }: { persona: 'admin' | 'principal'; schoolId: string }) {
  const { cards, settled, needs, abilities } = useLeaderToday(persona, schoolId)
  return <TodayBody cards={cards} settled={settled} needs={needs} abilities={abilities} />
}

/** The teacher (T3, T5). */
function TeacherTodayCards({ schoolId }: { schoolId: string }) {
  const { cards, settled, needs, day, abilities } = useTeacherToday(schoolId)
  return <TodayBody cards={cards} settled={settled} needs={needs} day={day} abilities={abilities} />
}

/** The accountant (T4). */
function AccountantTodayCards({ schoolId }: { schoolId: string }) {
  const { cards, settled, needs, day, abilities } = useAccountantToday(schoolId)
  return <TodayBody cards={cards} settled={settled} needs={needs} day={day} abilities={abilities} />
}

export function PortraitToday({ persona, schoolId }: { persona: PhonePersona; schoolId: string }) {
  const { t } = useTranslation('nav')
  return (
    <MobilePageFrame chrome="root" title={t('phoneTabs.today')}>
      {/* Full bleed (review F11): the card row brings its own 16px inset, and the title's 8px sits above it. */}
      <div data-page="phone-today" className="-mx-4 -mt-3 flex flex-col">
        <OfflineBanner className="mx-4 mb-3 rounded-xl" />
        {persona === 'teacher' ? (
          <TeacherTodayCards schoolId={schoolId} />
        ) : persona === 'accountant' ? (
          <AccountantTodayCards schoolId={schoolId} />
        ) : (
          <LeaderToday persona={persona} schoolId={schoolId} />
        )}
      </div>
    </MobilePageFrame>
  )
}
