import type { ReactNode } from 'react'
import { NoAccess } from '@edforge/ui'
import { useAppStore } from '../../stores/app.store'
import { useCanMoney } from './useCanMoney'

/** A fee or discount form opens only for someone who may save it. */
export function FeeSetupOnly({ children }: { children: ReactNode }) {
  const can = useCanMoney(useAppStore((s) => s.activeSchoolId))
  return can('fee-setup') ? <>{children}</> : <NoAccess />
}
