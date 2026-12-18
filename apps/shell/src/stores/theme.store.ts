import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Appearance: Automatic ('system') follows the device's light or dark setting. */
export type Theme = 'light' | 'dark' | 'system'
/** Contrast (A-2, R-47): Automatic ('system') follows the device's Increase Contrast setting. */
export type Contrast = 'standard' | 'more' | 'system'
type ResolvedTheme = 'light' | 'dark'
/** The four themes tokens.css draws, on <html data-theme>. */
export type DataTheme = 'light' | 'dark' | 'light-more-contrast' | 'dark-more-contrast'

/** Where the choice lives on this device: the key the appearance always used, now with contrast beside it. */
export const THEME_STORAGE_KEY = 'edforge-theme'

interface ThemeState {
  theme: Theme
  contrast: Contrast
  resolvedTheme: ResolvedTheme
  dataTheme: DataTheme
  setTheme: (theme: Theme) => void
  setContrast: (contrast: Contrast) => void
}

export interface DevicePreferences {
  dark: boolean
  moreContrast: boolean
}

/** The one theme a pair of choices draws, given what the device asks for. */
export function resolveDataTheme(theme: Theme, contrast: Contrast, device: DevicePreferences): DataTheme {
  const dark = theme === 'system' ? device.dark : theme === 'dark'
  const more = contrast === 'system' ? device.moreContrast : contrast === 'more'
  const base: ResolvedTheme = dark ? 'dark' : 'light'
  return more ? `${base}-more-contrast` : base
}

const DARK_QUERY = '(prefers-color-scheme: dark)'
const MORE_QUERY = '(prefers-contrast: more)'

function devicePreferences(): DevicePreferences {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return { dark: false, moreContrast: false }
  return { dark: window.matchMedia(DARK_QUERY).matches, moreContrast: window.matchMedia(MORE_QUERY).matches }
}

/** Sets data-theme, keeps `.dark` for the `dark:` variant (both dark themes), and the colour scheme. */
function applyTheme(dataTheme: DataTheme) {
  const root = document.documentElement
  const dark = dataTheme.startsWith('dark')
  root.dataset.theme = dataTheme
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
}

function resolveAndApply(theme: Theme, contrast: Contrast): Pick<ThemeState, 'resolvedTheme' | 'dataTheme'> {
  const dataTheme = resolveDataTheme(theme, contrast, devicePreferences())
  if (typeof document !== 'undefined') applyTheme(dataTheme)
  return { dataTheme, resolvedTheme: dataTheme.startsWith('dark') ? 'dark' : 'light' }
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'system',
      contrast: 'system',
      resolvedTheme: 'light',
      dataTheme: 'light',

      setTheme: (theme: Theme) => set({ theme, ...resolveAndApply(theme, get().contrast) }),
      setContrast: (contrast: Contrast) => set({ contrast, ...resolveAndApply(get().theme, contrast) }),
    }),
    {
      name: THEME_STORAGE_KEY,
      // Version 0 held the appearance alone; contrast starts on Automatic.
      version: 1,
      partialize: (state) => ({ theme: state.theme, contrast: state.contrast }),
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Partial<Pick<ThemeState, 'theme' | 'contrast'>>
        return { theme: old.theme ?? 'system', contrast: version < 1 ? 'system' : (old.contrast ?? 'system') }
      },
      onRehydrateStorage: () => (state) => {
        if (state) Object.assign(state, resolveAndApply(state.theme, state.contrast))
      },
    },
  ),
)

// Until the person chooses, the theme follows the device: light or dark, and Increase Contrast.
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const follow = () => {
    const { theme, contrast } = useThemeStore.getState()
    if (theme === 'system' || contrast === 'system') useThemeStore.setState(resolveAndApply(theme, contrast))
  }
  for (const query of [DARK_QUERY, MORE_QUERY]) window.matchMedia(query).addEventListener?.('change', follow)
}
