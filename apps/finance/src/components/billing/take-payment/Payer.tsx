/**
 * Who pays: the child or family as a header with "Someone else", and the
 * brothers and sisters as chips, each with what it is to collect, that can
 * be left out. A child with no family can still bring another student.
 */
import { useState } from 'react'
import { personPicture } from '@edforge/ui/avatar'
import { Plus } from 'lucide-react'
import { useContactReach } from '@edforge/finance-services'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, Checkbox, cn } from '@edforge/ui'
import { familyContactId, type FamilyResponse } from '@edforge/types'
import type { WhoToken } from '../../../lib/finance'
import { WhoField } from '../bill/WhoField'
import type { Child } from './pay-model'

export interface PayerProps {
  schoolId: string
  family: Pick<FamilyResponse, 'name' | 'primaryContact'> | null
  children: readonly Child[]
  left: ReadonlySet<string>
  onToggle: (studentId: string) => void
  toCollect: (studentId: string) => number
  gradeLabel: (g: string) => string
  money: (n: number) => string
  owesAll: number
  onSomeoneElse: () => void
  onAdd: (token: WhoToken) => void
  families: readonly FamilyResponse[]
}

export function Payer(p: PayerProps) {
  const { t } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`takePayment.payer.${key}`, o)
  const [adding, setAdding] = useState(false)
  const first = p.children[0]
  const contact = p.family?.primaryContact as { name?: string; phone?: string } | undefined
  const { mayReach } = useContactReach(p.schoolId, p.children.map((c) => c.studentId))
  const phone = contact && mayReach({ ...contact, contactId: p.family ? familyContactId(p.family) : undefined }) ? contact.phone : undefined
  const sub = p.family
    ? [contact?.name && k('contact', { name: contact.name }), phone, k('together')].filter(Boolean).join(' · ')
    : [first?.grade ? p.gradeLabel(first.grade) : '', k('noFamily'), k('owes', { amount: p.money(p.owesAll) })].filter(Boolean).join(' · ')

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <span className="flex -space-x-3">
          {p.children.slice(0, 3).map((c) => (
            <Avatar key={c.studentId} name={c.name} src={personPicture('student', c.studentId)} size="lg" className="ring-2 ring-[rgb(var(--background-primary))]" />
          ))}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold text-[rgb(var(--text-primary))]">{p.family ? p.family.name : first?.name}</h2>
          <p className="text-sm text-[rgb(var(--text-secondary))]">{sub}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={p.onSomeoneElse}>
          {k('someoneElse')}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={k('children')}>
        {p.children.map((c) => {
          const on = !p.left.has(c.studentId)
          return (
            <label key={c.studentId} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm', on ? 'border-[rgb(var(--tint))] bg-[rgb(var(--tint-soft)/0.6)]' : 'border-[rgb(var(--border-primary)/0.5)] opacity-70')}>
              <Avatar decorative name={c.name} src={personPicture('student', c.studentId)} size="sm" />
              <span>
                <b className="block text-[rgb(var(--text-primary))]">{c.name}</b>
                <span className="text-xs text-[rgb(var(--text-secondary))]">{[c.grade ? p.gradeLabel(c.grade) : '', k('collect', { amount: p.money(p.toCollect(c.studentId)) })].filter(Boolean).join(' · ')}</span>
              </span>
              <Checkbox size="sm" checked={on} onChange={() => p.onToggle(c.studentId)} aria-label={k('include', { name: c.name })} />
            </label>
          )
        })}
        {adding ? (
          <div className="min-w-80 flex-1">
            <WhoField
              schoolId={p.schoolId}
              tokens={[]}
              onChange={(next) => {
                const tk = next[0]
                if (tk) p.onAdd(tk)
                setAdding(false)
              }}
              families={[]}
              grades={[]}
              gradeLabel={p.gradeLabel}
              quick={[]}
              placeholder={t('takePayment.payer.addPlaceholder')}
            />
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-2 rounded-xl border border-dashed border-[rgb(var(--border-primary))] px-3 py-3 text-sm text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--tint))]">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {p.family ? k('addStudent') : k('addSibling')}
          </button>
        )}
      </div>
    </div>
  )
}
