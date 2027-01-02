/**
 * Take a payment (design 2.0, finance/counter/take-payment): who is paying,
 * their bills and the money, then the receipt. Only the admin, the accountant
 * and the principal reach it.
 */
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useDockPlace } from '@edforge/config/dock-place'
import { navigateApp } from '@edforge/config/school-context-channel'
import { NoAccess, PageHead, TaskCommit, TaskPage, useIsPhone, useMediaQuery, useTaskFrame } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useCounter, type CounterSearch } from './useCounter'
import { FindStep } from './FindStep'
import { PayStep } from './PayStep'
import { PaidStep } from './PaidStep'
import { useTakeHold, useTakeLabel } from './Take'
import { HeldPaymentNotice } from '../../components/shared/HeldPaymentNotice'
import { useCounterWords } from './words'
import { AlertCircle, Plus, RefreshCw } from 'lucide-react'
import './counter.css'

export default function CounterPage() {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as CounterSearch
  const { k } = useCounterWords()
  if (!schoolId) return <p className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{k('selectSchool')}</p>
  return <Counter key={schoolId} schoolId={schoolId} search={search} />
}

function Counter({ schoolId, search }: { schoolId: string; search: CounterSearch }) {
  const c = useCounter(schoolId, search)
  const { k } = useCounterWords()
  const navigate = useNavigate()
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const desktop = !phone && !touch
  const cancel = () => navigateApp('/finance/payments')
  // The shell's task bar names the task and has no dock; the way out is at the page's foot (DK-16).
  useTaskFrame({ title: k('title'), onCancel: c.step === 'pay' ? () => c.pick(null) : cancel })
  useDockPlace({ shape: 'task', kind: 'Payment' })
  const hold = useTakeHold(c)
  const label = useTakeLabel(c)

  if (!c.allowed) return <NoAccess />

  const unsure = c.state === 'unsure' || c.state === 'checking'
  return (
    <TaskPage>
      {desktop ? (
        <PageHead
          back={{ label: k('payments'), onPress: () => void navigate({ to: '/payments' }) }}
          title={c.step === 'find' ? k('whoTitle') : k('title')}
          sub={c.step === 'find' ? k('whoSub') : undefined}
        />
      ) : null}
      {!desktop && c.step === 'find' ? (
        <h1 data-head-at-rest="" className="mt-0 mb-3 font-display text-[1.875rem] leading-9 font-[650] tracking-[-0.02em]">
          {k('whoTitle')}
        </h1>
      ) : null}
      {c.step !== 'paid' && !unsure && (
        <HeldPaymentNotice
          schoolId={schoolId}
          students={c.step === 'pay' ? c.students : []}
          skip={c.sent}
          onShow={c.pick}
          onSettled={c.reread}
        />
      )}
      {c.step === 'find' && <FindStep schoolId={schoolId} today={c.today} ownsDrawer={c.ownsDrawer} onPick={c.pick} />}
      {c.step === 'pay' && <PayStep c={c} commits={desktop} />}
      {c.step === 'paid' && (
        <PaidStep
          c={c}
          schoolId={schoolId}
          commits={desktop}
        />
      )}
      {!desktop && c.step === 'find' && <TaskCommit wayOut={{ label: k('cancel'), onPress: cancel }} />}
      {!desktop && c.step === 'paid' && (
        <TaskCommit finished quiet={{ label: k('done'), onPress: cancel }} commit={{ label: k('nextPayment'), icon: <Plus aria-hidden="true" className="h-4.5 w-4.5" />, onPress: c.next }} />
      )}
      {!desktop && c.step === 'pay' && c.loading && (
        <TaskCommit wayOut={{ label: k('cancel'), onPress: () => c.pick(null) }} commit={{ label: k('takeLoading'), enabled: false, onPress: () => {} }} />
      )}
      {!desktop && c.step === 'pay' && !c.loading && (
        <TaskCommit
          // A tablet has the drawer and the reason on the page; a phone says them in the foot.
          outcome={
            unsure ? (
              <span role="alert" className="ct-unsure ct-unsure-foot ef-glass">
                <AlertCircle aria-hidden="true" />
                <span>
                  <b>{k('mayBeRecorded')}</b> {k('connectionDropped')}
                </span>
              </span>
            ) : phone ? (
              k('summary', { count: c.ticked.size })
            ) : undefined
          }
          // Offline is said by the line at the top; the button is off.
          blocked={phone && !unsure && c.hold !== 'offline' ? (hold ?? undefined) : undefined}
          busy={c.state === 'busy' ? k('taking') : undefined}
          wayOut={{ label: k('cancel'), onPress: () => c.pick(null) }}
          commit={{
            label,
            icon: unsure ? <RefreshCw aria-hidden="true" className="h-4.5 w-4.5" /> : undefined,
            enabled: c.state !== 'checking' && c.hold !== 'offline' && (unsure || (!hold && c.lines.length > 0)),
            onPress: () => void (unsure ? c.check() : c.take()),
          }}
        />
      )}
    </TaskPage>
  )
}
