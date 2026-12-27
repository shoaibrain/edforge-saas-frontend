import { usePermission, usePersonas } from '@edforge/abac'
import { canStart, moneyRight, type FinancePersona, type MoneyAction } from './rights'

const FINANCE: readonly string[] = ['admin', 'principal', 'vice-principal', 'accountant', 'parent']

/** Jobs the server takes only with `billing:create`, so the person's own permission decides them too. */
const NEEDS_CREATE: ReadonlySet<MoneyAction> = new Set(['take-payment', 'take-payment-from-family-record', 'bill-students'])

/** Whether the signed-in person may start `action` at this school, by the finance rights table. */
export function useCanMoney(schoolId: string | null | undefined): (action: MoneyAction) => boolean {
  const personas = usePersonas(undefined, schoolId).filter((p): p is FinancePersona => FINANCE.includes(p))
  const mayCreate = usePermission('create', 'billing', schoolId ?? undefined)
  return (action) => canStart(moneyRight(personas, action)) && (mayCreate || !NEEDS_CREATE.has(action))
}
