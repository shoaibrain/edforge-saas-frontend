/**
 * Take a payment (design 2.0, finance/counter/take-payment): who is paying,
 * their bills and the money, then the receipt. Only the admin, the accountant
 * and the principal reach it.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useDockPlace } from '@edforge/config/dock-place'
import { navigateApp } from '@edforge/config/school-context-channel'
import { getIdTokenPayload } from '@edforge/auth'
import { usePersonas } from '@edforge/abac'
import { NoAccess, PageHead, TaskCommit, TaskPage, useIsPhone, useMediaQuery, useTaskFrame } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useCounter, type CounterSearch } from './useCounter'
import { FindStep } from './FindStep'
import { PayStep } from './PayStep'
import { PaidStep } from './PaidStep'
import { useTakeHold, useTakeLabel } from './Take'
import { HeldPaymentNotice } from '../../components/shared/HeldPaymentNotice'
import { useCounterWords } from './words'

export default function CounterPage() {
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const search = useSearch({ strict: false }) as CounterSearch
  const { k } = useCounterWords()
  if (!schoolId) return <p className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{k('selectSchool')}</p>
  return <Counter key={schoolId} schoolId={schoolId} search={search} />
}

/** The accountant's drawer is their own; the admin and principal see the whole counter. */
function useOwnDrawer(schoolId: string): string | null | undefined {
  const personas = usePersonas(undefined, schoolId)
  const own = personas.includes('accountant') && !personas.includes('admin') && !personas.includes('principal')
  /** Undefined while the sign-in is read; empty when it names nobody, so no drawer is guessed. */
  const [userId, setUserId] = useState<string>()
  useEffect(() => {
    // The server records the services' user id, not the sign-in's own.
    void getIdTokenPayload().then((p) => setUserId(((p as Record<string, unknown> | null)?.['custom:edforgeUserId'] as string | undefined) ?? p?.sub ?? ''))
  }, [])
  return own ? userId : null
}

function Counter({ schoolId, search }: { schoolId: string; search: CounterSearch }) {
  const c = useCounter(schoolId, search)
  const own = useOwnDrawer(schoolId)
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
          back={c.step === 'pay' ? { label: k('title'), onPress: () => c.pick(null) } : { label: k('payments'), onPress: () => void navigate({ to: '/payments' }) }}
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
      {c.step === 'find' && <FindStep schoolId={schoolId} today={c.today} own={own} onPick={c.pick} />}
      {c.step === 'pay' && <PayStep c={c} />}
      {c.step === 'paid' && (
        <PaidStep
          c={c}
          schoolId={schoolId}
          onOpenAccount={() => void navigate({ to: '/accounts/$studentId', params: { studentId: c.studentId! }, search: {} })}
        />
      )}
      {!desktop && c.step === 'find' && <TaskCommit wayOut={{ label: k('cancel'), onPress: cancel }} />}
      {!desktop && !phone && c.step === 'pay' && <TaskCommit wayOut={{ label: k('cancel'), onPress: () => c.pick(null) }} />}
      {!desktop && c.step === 'paid' && (
        <TaskCommit finished quiet={{ label: k('done'), onPress: cancel }} commit={{ label: k('nextPayment'), onPress: c.next }} />
      )}
      {phone && c.step === 'pay' && (
        <TaskCommit
          outcome={unsure ? k('connectionDropped') : k('summary', { count: c.ticked.size })}
          blocked={unsure && c.hold !== 'offline' ? undefined : (hold ?? undefined)}
          busy={c.state === 'busy' ? k('taking') : undefined}
          wayOut={{ label: k('cancel'), onPress: () => c.pick(null) }}
          commit={{ label, enabled: c.state !== 'checking' && c.hold !== 'offline' && c.lines.length > 0, onPress: () => void (unsure ? c.check() : c.take()) }}
        />
      )}
    </TaskPage>
  )
}
