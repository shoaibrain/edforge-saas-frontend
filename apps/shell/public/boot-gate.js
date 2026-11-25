// Shows the app-start loader in index.html only for a signed-in visit to an app
// page. Public pages (landing, about, sign-in…) paint their own content. A file,
// not an inline script, because the CSP allows only same-origin scripts.
;(function () {
  try {
    var path = location.pathname.replace(/\/+$/, '') || '/'
    if (/^\/(about|contact|privacy|terms|security|legal\/accessibility|login|forgot-password)$/.test(path)) return
    var snapshot = JSON.parse(localStorage.getItem('edforge-auth') || 'null')
    if (!snapshot || !snapshot.state || snapshot.state.isAuthenticated !== true) return
    document.documentElement.classList.add('ef-booting')
    window.__efBootAt = performance.now()
  } catch {
    // storage unavailable: no loader
  }
})()
