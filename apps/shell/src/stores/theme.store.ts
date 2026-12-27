import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Appearance: Automatic ('system') follows the device's light or dark setting. */
export type Theme = 'light' | 'dark' | 'system'
/** Contrast (A-2, R-47): Automatic ('system') follows the device's Increase Contrast setting. */
export type Contrast = 'standard' | 'more' | 'system'
/** Glass (A-15): how much of the page shows through the dock and the bars. Clear is where everyone starts. */
export type Glass = 'clear' | 'tinted' | 'solid'
type ResolvedTheme = 'light' | 'dark'
/** The four themes tokens.css draws, on <html data-theme>. */
export type DataTheme = 'light' | 'dark' | 'light-more-contrast' | 'dark-more-contrast'

/** Where the choice lives on this device: the key the appearance always used, now with contrast beside it. */
export const THEME_STORAGE_KEY = 'edforge-theme'

interface ThemeState {
  theme: Theme
  contrast: Contrast
  glass: Glass
  resolvedTheme: ResolvedTheme
  dataTheme: DataTheme
  setTheme: (theme: Theme) => void
  setContrast: (contrast: Contrast) => void
  setGlass: (glass: Glass) => void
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
  // The installed app's status bar takes the page ground of the chosen appearance.
  const ground = getComputedStyle(root).getPropertyValue('--background-primary').trim()
  if (ground) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${ground.split(/\s+/).join(', ')})`)
}

/** The root class tokens.css reads for a glass level; Clear has none. */
function applyGlass(glass: Glass) {
  const root = document.documentElement
  root.classList.toggle('ef-glass-tinted', glass === 'tinted')
  root.classList.toggle('ef-glass-solid', glass === 'solid')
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
      glass: 'clear',
      resolvedTheme: 'light',
      dataTheme: 'light',

      setTheme: (theme: Theme) => set({ theme, ...resolveAndApply(theme, get().contrast) }),
      setContrast: (contrast: Contrast) => set({ contrast, ...resolveAndApply(get().theme, contrast) }),
      setGlass: (glass: Glass) => {
        if (typeof document !== 'undefined') applyGlass(glass)
        set({ glass })
      },
    }),
    {
      name: THEME_STORAGE_KEY,
      // Version 0 held the appearance alone; contrast starts on Automatic. Version 2 adds glass, starting Clear.
      version: 2,
      partialize: (state) => ({ theme: state.theme, contrast: state.contrast, glass: state.glass }),
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Partial<Pick<ThemeState, 'theme' | 'contrast' | 'glass'>>
        return { theme: old.theme ?? 'system', contrast: version < 1 ? 'system' : (old.contrast ?? 'system'), glass: old.glass ?? 'clear' }
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return
        Object.assign(state, resolveAndApply(state.theme, state.contrast))
        if (typeof document !== 'undefined') applyGlass(state.glass)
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
