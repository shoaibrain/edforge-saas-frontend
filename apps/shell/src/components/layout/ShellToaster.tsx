/**
 * The app's one toaster, at the top so a toast never covers a Save button or
 * a drawer's footer: top right on a tablet or desktop, top centre on a phone
 * (`toasterPlacement`, #976 QA P2). It takes the appearance on screen, so a
 * toast is dark when the app is, including when the app follows the device.
 */
import { useBreakpoint } from '@edforge/ui'
import { Toaster } from 'sonner'
import { toasterPlacement } from '../../lib/toaster'
import { useThemeStore } from '../../stores/theme.store'

export function ShellToaster() {
  const placement = toasterPlacement(useBreakpoint())
  const theme = useThemeStore((s) => s.resolvedTheme)
  return <Toaster {...placement} theme={theme} richColors closeButton toastOptions={{ duration: 4000, className: 'font-sans' }} />
}
