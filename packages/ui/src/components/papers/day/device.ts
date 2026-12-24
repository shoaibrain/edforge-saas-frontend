import { useIsPhone } from '../../../hooks/useBreakpoint'
import { useMediaQuery } from '../../../hooks/useMediaQuery'

export type DayDevice = 'phone' | 'ipad' | 'desktop'

/** The kit's d-phone, d-ipad and d-desktop, as the first-day parts draw for them. */
export function useDayDevice(): DayDevice {
  const phone = useIsPhone()
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone ? 'phone' : touch ? 'ipad' : 'desktop'
}
