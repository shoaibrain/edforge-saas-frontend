import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { useEffect } from 'react'

export function PublicLayout() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to="/login" className="flex items-center gap-2 font-semibold text-foreground">
            <img src="/logo.svg" alt="" className="h-7 w-7" />
            EdForge
          </Link>
          <Link to="/login" className="text-sm font-medium text-primary hover:underline">
            Sign in
          </Link>
        </div>
      </header>
      <main id="main-content">
        <Outlet />
      </main>
    </div>
  )
}
