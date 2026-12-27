/**
 * Whether Today decides leave and money itself, and whether its panel is open.
 * The panel's address is `/home#decisions`, so Back closes it.
 */
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { seesMoneyApprovals, usePersonas } from '@edforge/abac'
import { useFeature } from '@edforge/api-client/features'

export const DECISIONS_HREF = '#decisions'

export function useDecisionsPanel(schoolId: string) {
  const on = useFeature('acadApprovalsInbox')
  const personas = usePersonas(undefined, schoolId)
  const open = useRouterState({ select: (s) => s.location.hash === 'decisions' })
  const navigate = useNavigate()
  return { on, open, money: seesMoneyApprovals(personas), close: () => void navigate({ to: '.', hash: '', replace: true }) }
}
