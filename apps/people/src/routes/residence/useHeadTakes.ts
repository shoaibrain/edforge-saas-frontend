import { useFeatureSwitches } from '@edforge/api-client/features'

/** The server takes a residence head's stays and pass decisions (edforge 2665). */
export function useHeadTakes(): boolean {
  const { isOn } = useFeatureSwitches()
  return isOn('acadWardens') && isOn('acadWardenDecides')
}
