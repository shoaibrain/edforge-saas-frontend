// Shows the app-start loader in index.html only for a signed-in visit to an app
// page. Public pages (landing, about, sign-in…) paint their own content. A file,
// not an inline script, because the CSP allows only same-origin scripts.
// It first applies the stored appearance (theme.store.ts, 'edforge-theme'), so
// a dark reload paints the loader and the page dark from the first frame (L-12).
;(function () {
  try {
    var stored = JSON.parse(localStorage.getItem('edforge-theme') || 'null')
    var theme = (stored && stored.state && stored.state.theme) || 'system'
    var dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch {
    // storage unavailable: the theme store applies it once the app loads
  }
})()
;(function () {
  try {
    var path = location.pathname.replace(/\/+$/, '') || '/'
    if (/^\/(about|contact|privacy|terms|security|legal\/accessibility|login|forgot-password)$/.test(path)) return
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
