/**
 * /academics/exams — route-level switch (wave-4 plan §10): the new list while
 * `acadExamsList` is on, the legacy module unchanged while it is off.
 */
import { useAcadFlag } from '@edforge/abac'
import { ExamsModule as LegacyExamsModule } from './legacy/ExamsModule'
import { ExamsPage } from './ExamsPage'

export function ExamsModule() {
  return useAcadFlag('acadExamsList') ? <ExamsPage /> : <LegacyExamsModule />
}

export default ExamsModule
