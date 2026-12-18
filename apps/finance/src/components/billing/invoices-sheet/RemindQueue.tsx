/**
 * Remind guardians one family after another. There is no bulk reminder in the
 * API: each reminder is the follow-up draft the person sends themselves
 * (WhatsApp or a copy) and then records as a notice, so "Remind 3 guardians"
 * walks the three in turn. Closing one moves to the next.
 */
import { useState } from 'react'
import { useCreateCollectionNote, useStudentAccountsInfinite } from '@edforge/finance-services'
import type { StudentAccount } from '@edforge/types'
import { RemindDialog } from '../follow-up/RemindDialog'
import type { RemindTarget } from './invoices-sheet'

export function RemindQueue({ schoolId, targets, money, day, onDone }: { schoolId: string; targets: readonly RemindTarget[]; money: (n: number) => string; day: (iso: string) => string; onDone: () => void }) {
  const [at, setAt] = useState(0)
  const target = targets[at]
  const notes = useCreateCollectionNote(schoolId)
  const fetched = useStudentAccountsInfinite(target && !target.account ? schoolId : '', { studentId: target?.studentId, include: 'payerContact' })
  if (!target) return null
  const account = target.account ?? (fetched.items as StudentAccount[]).find((a) => a.studentId === target.studentId)
  const next = () => (at + 1 < targets.length ? setAt(at + 1) : onDone())
  return (
    <RemindDialog
      key={target.studentId}
      studentName={target.studentName}
      family={account?.familyName ?? account?.payerContact?.name ?? target.studentName}
      amount={money(target.amount)}
      oldestDue={day(target.oldestDue)}
      phone={account?.payerContact?.phone}
      brokenPromise={account?.promise?.state === 'broken'}
      onSent={async (text) => {
        await notes.mutateAsync({ kind: 'notice', studentId: target.studentId, channel: 'whatsapp', text })
      }}
      onClose={next}
    />
  )
}
