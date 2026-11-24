import { useEffect } from 'react'

// Google Fonts stylesheets that only some pages use. index.html links only the
// fonts every first paint needs; these are appended when their pages mount.
export const FONT_STYLESHEETS = {
  fraunces:
    'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,0..100;1,9..144,300..700,0..100&display=swap',
  geist: 'https://fonts.googleapis.com/css2?family=Geist:wght@300..800&family=Geist+Mono:wght@400..600&display=swap',
  // display=optional avoids a swap flash on the landing hero h1.
  instrumentSerif: 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=optional',
  jetbrainsMono: 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&display=swap',
} as const

export type FontStylesheet = keyof typeof FONT_STYLESHEETS

export function loadFontStylesheet(font: FontStylesheet): void {
  if (typeof document === 'undefined') return
  const href = FONT_STYLESHEETS[font]
  if (document.head.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

export function useFontStylesheets(...fonts: FontStylesheet[]): void {
  const key = fonts.join(',')
  useEffect(() => {
    key.split(',').forEach((font) => loadFontStylesheet(font as FontStylesheet))
  }, [key])
}
