import { useTranslation } from 'react-i18next'

export interface ImportStep {
  id: string
  label: string
}

export const IMPORT_STEP_IDS = ['bring', 'match', 'check', 'add'] as const
export type ImportStepId = (typeof IMPORT_STEP_IDS)[number]

export function useImportSteps(): ImportStep[] {
  const { t } = useTranslation('common')
  return IMPORT_STEP_IDS.map((id) => ({ id, label: t(`importKit.steps.${id}`) }))
}
