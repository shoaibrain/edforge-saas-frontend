/**
 * Frame of the public legal pages (/privacy, /terms, /security): the
 * signed-out canvas with a sky band carrying the logo row, a Sign in button,
 * the page title and a strip of the school town (idle motion only), then a
 * reading sheet that overlaps the band. The page copy is English only, so
 * there is no language switch here.
 */

import { useEffect } from 'react'
import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { useReducedMotion } from 'framer-motion'
import { useFontStylesheets } from '../../lib/font-stylesheets'
import { BrandMark } from '../auth/BrandMark'
import { LATIN_LETTERS, useTimeOfDay } from '../auth/sign-in/scene'
import { SchoolTownScene } from '../auth/sign-in/SchoolTownScene'
import '../auth/sign-in/sign-in.css'
import './public.css'

const TITLES: Record<string, string> = {
  '/privacy': 'Privacy Policy',
  '/terms': 'Terms of Service',
  '/security': 'Security',
}

export function PublicLayout() {
  useFontStylesheets('signIn')
  const location = useLocation()
  const reducedMotion = Boolean(useReducedMotion())
  const timeOfDay = useTimeOfDay()
  const path = location.pathname.replace(/\/+$/, '')
  const title = TITLES[path]

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="pl-root" data-tod={timeOfDay} lang="en">
      <header className="pl-band">
        <div className="pl-band-inner">
          <div className="pl-top">
            <Link to="/login" className="si-brand" aria-label="EdForge, sign in">
              <BrandMark />
              <span className="si-brand-word">EdForge</span>
            </Link>
            <Link to="/login" className="pl-signin">
              Sign in
            </Link>
          </div>
          {title ? <h1 className="pl-title">{title}</h1> : null}
        </div>
        <div className="pl-town" aria-hidden="true">
          <SchoolTownScene
            timeOfDay={timeOfDay}
            letters={LATIN_LETTERS}
            devanagari={false}
            reducedMotion={reducedMotion}
          />
        </div>
      </header>
      <main id="main-content" className="pl-sheet">
        <Outlet />
      </main>
    </div>
  )
}
