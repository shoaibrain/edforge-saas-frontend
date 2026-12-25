import { usePersonas } from '@edforge/abac'
import { canStart, moneyRight, type FinancePersona, type MoneyAction } from './rights'

const FINANCE: readonly string[] = ['admin', 'principal', 'vice-principal', 'accountant', 'parent']

/** Whether the signed-in person may start `action` at this school, by the finance rights table. */
export function useCanMoney(schoolId: string | null | undefined): (action: MoneyAction) => boolean {
  const personas = usePersonas(undefined, schoolId).filter((p): p is FinancePersona => FINANCE.includes(p))
  return (action) => canStart(moneyRight(personas, action))
}
