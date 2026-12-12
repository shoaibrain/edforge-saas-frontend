import { Building2, CalendarDays, Clock, Users, type LucideIcon } from 'lucide-react'

export type SetupStepId = 'year' | 'classes' | 'day' | 'rooms'
export type SetupStepState = 'done' | 'check' | 'todo'
export type SetupStatus = Record<SetupStepId, SetupStepState>

export interface SetupStep {
  id: SetupStepId
  icon: LucideIcon
  href: string
}

export const SETUP_STEPS: readonly SetupStep[] = [
  { id: 'year', icon: CalendarDays, href: '/academics/setup/year' },
  { id: 'classes', icon: Users, href: '/academics/setup/classes' },
  { id: 'day', icon: Clock, href: '/academics/setup/periods' },
  { id: 'rooms', icon: Building2, href: '/academics/setup/rooms' },
]
