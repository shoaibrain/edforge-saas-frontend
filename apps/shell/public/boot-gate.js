// Shows the app-start loader in index.html only for a signed-in visit to an app
// page. Public pages (sign-in, legal pages) paint their own content. A file,
// not an inline script, because the CSP allows only same-origin scripts.
// It first applies the stored appearance, contrast and glass (theme.store.ts,
// 'edforge-theme'), so a reload paints the loader and the page in the right one
// of the four themes from the first frame (L-12, FS-4). Automatic follows the
// device: prefers-color-scheme and prefers-contrast.
;(function () {
  try {
    var stored = JSON.parse(localStorage.getItem('edforge-theme') || 'null')
    var state = (stored && stored.state) || {}
    var theme = state.theme || 'system'
    var contrast = state.contrast || 'system'
    var dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    var more = contrast === 'more' || (contrast === 'system' && window.matchMedia('(prefers-contrast: more)').matches)
    var root = document.documentElement
    root.setAttribute('data-theme', (dark ? 'dark' : 'light') + (more ? '-more-contrast' : ''))
    root.classList.toggle('dark', dark)
    root.style.colorScheme = dark ? 'dark' : 'light'
    var bar = document.querySelector('meta[name="theme-color"]')
    if (bar) bar.setAttribute('content', dark ? (more ? '#0a0907' : '#131210') : more ? '#f2eee7' : '#f2efe9')
    if (state.glass === 'tinted' || state.glass === 'solid') root.classList.add('ef-glass-' + state.glass)
  } catch {
    // storage unavailable: the theme store applies it once the app loads
  }
})()
;(function () {
  try {
    var path = location.pathname.replace(/\/+$/, '') || '/'
    if (/^\/(privacy|terms|security|login|forgot-password)$/.test(path)) return
    var snapshot = JSON.parse(localStorage.getItem('edforge-auth') || 'null')
    if (!snapshot || !snapshot.state || snapshot.state.isAuthenticated !== true) return
    var root = document.documentElement
    root.classList.add('ef-booting')
    // Safety release if the app never takes over (failed script, unexpected route).
    setTimeout(function () {
      root.classList.remove('ef-booting')
    }, 20000)
  } catch {
    // storage unavailable: no loader
  }
})()
