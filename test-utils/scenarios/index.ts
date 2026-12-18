import type { RequestHandler } from 'msw'
import { financeScenarios } from './finance'
import { chequeScenarios } from './cheques'

// The pending manifest's Cheques screen (#1505) reads the same review school.
const pendingScenarios = Object.fromEntries(Object.entries(chequeScenarios).map(([name, build]) => [name, build()]))

export const scenarios: Record<string, RequestHandler[]> = { ...financeScenarios, ...pendingScenarios }

export function scenarioHandlers(name: string): RequestHandler[] {
  const found = scenarios[name]
  if (!found) throw new Error(`Unknown scenario "${name}". Known: ${Object.keys(scenarios).length} scenarios, named <screen id>:<state>.`)
  return found
}
