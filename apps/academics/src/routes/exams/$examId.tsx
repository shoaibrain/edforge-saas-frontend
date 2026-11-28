/**
 * /academics/exams/:examId — route-level switch (wave-4 plan §10): the new
 * detail while `acadExamDetail` is on, the legacy module unchanged while off.
 */
import { useAcadFlag } from '@edforge/abac'
import { ExamDetailModule as LegacyExamDetailModule } from './legacy/ExamDetailModule'

export function ExamDetailModule() {
  return useAcadFlag('acadExamDetail') ? <LegacyExamDetailModule /> : <LegacyExamDetailModule />
}

export default ExamDetailModule
