/**
 * Frame shared by the signed-out auth pages (sign in, password reset): one
 * scene. The sky is the page background, the school town runs the full width
 * along the bottom above a plain ground strip, and the card stands in the
 * scene with its bottom edge over the hills. Pages supply the card's content.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useReducedMotion } from 'framer-motion'
import { useTranslation } from '@edforge/i18n'
import { getTimeOfDay, type TimeOfDay } from '../../lib/greeting'
import { SchoolTownScene } from './sign-in/SchoolTownScene'
import { BrandMark } from './BrandMark'
import { AuthFooter } from './AuthFooter'
import { useFontStylesheets } from '../../lib/font-stylesheets'
import './sign-in/sign-in.css'

export const LATIN_LETTERS = ['A', 'B', 'C'] as const
export const DEVANAGARI_LETTERS = ['क', 'ख', 'ग'] as const

/** The arrival plays once per browser session (sessionStorage), and never with reduced motion. */
export const ARRIVAL_KEY = 'edforge-town-arrived'

function useArrivalOnce(): boolean {
  const [arrive] = useState(() => {
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
      return window.sessionStorage.getItem(ARRIVAL_KEY) === null
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      window.sessionStorage.setItem(ARRIVAL_KEY, '1')
    } catch {
      // storage unavailable: the arrival simply plays on each visit
    }
  }, [])
  return arrive
}

export function useTimeOfDay(): TimeOfDay {
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(getTimeOfDay)
  useEffect(() => {
    const id = window.setInterval(() => setTimeOfDay(getTimeOfDay()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return timeOfDay
}

interface AuthLayoutProps {
  children: ReactNode
  /** While a request is in flight the school's windows light up one by one. */
  busy?: boolean
  /** The page's current step, for step-specific card layout (e.g. the reset code step). */
  step?: string
}

export function AuthLayout({ children, busy = false, step }: AuthLayoutProps) {
  useFontStylesheets('signIn')
  const { t, i18n } = useTranslation('auth')
  const reducedMotion = Boolean(useReducedMotion())
  const timeOfDay = useTimeOfDay()
  const devanagari = (i18n.language ?? '').startsWith('ne')
  const arrival = useArrivalOnce() && !reducedMotion

  return (
    <div className="si-root" data-tod={timeOfDay} data-arrive={arrival || undefined}>
      <div className="si-frame">
        <header className="si-top">
          <Link to="/" className="si-brand" aria-label="EdForge home">
            <BrandMark />
            <span className="si-brand-word">EdForge</span>
          </Link>
        </header>
        <div className="si-hello">
          <p className="si-greet">{t(`signInScene.greeting.${timeOfDay}`)}</p>
          <p className="si-tagline">{t('signInScene.tagline', 'Build the school day, one block at a time.')}</p>
        </div>
        <main className="si-main">
          <div className="si-card-wrap">
            <div className="si-card-shadow" aria-hidden="true" />
            <div className="si-card" data-step={step}>
              {children}
            </div>
          </div>
        </main>
      </div>

      <div className="si-land" aria-hidden="true">
        <SchoolTownScene
          timeOfDay={timeOfDay}
          letters={devanagari ? DEVANAGARI_LETTERS : LATIN_LETTERS}
          devanagari={devanagari}
          reducedMotion={reducedMotion}
          busy={busy}
          arrival={arrival}
          parallax
        />
      </div>
      <div className="si-ground">
        <AuthFooter />
      </div>
    </div>
  )
}
