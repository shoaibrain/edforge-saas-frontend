// Shows the app-start loader in index.html only for a signed-in visit to an app
// page. Public pages (landing, about, sign-in…) paint their own content. A file,
// not an inline script, because the CSP allows only same-origin scripts.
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
