import type { RequestHandler } from 'msw'
import { financeScenarios } from './finance'

export const scenarios: Record<string, RequestHandler[]> = { ...financeScenarios }

export function scenarioHandlers(name: string): RequestHandler[] {
  const found = scenarios[name]
  if (!found) throw new Error(`Unknown scenario "${name}". Known: ${Object.keys(scenarios).length} scenarios, named <screen id>:<state>.`)
  return found
}
