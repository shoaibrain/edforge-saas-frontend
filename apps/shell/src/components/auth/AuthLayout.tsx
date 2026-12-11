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
import { useFontStylesheets } from '../../lib/font-stylesheets'
import './sign-in/sign-in.css'

export const LATIN_LETTERS = ['A', 'B', 'C'] as const
export const DEVANAGARI_LETTERS = ['क', 'ख', 'ग'] as const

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
}

export function AuthLayout({ children }: AuthLayoutProps) {
  useFontStylesheets('signIn')
  const { t, i18n } = useTranslation('auth')
  const reducedMotion = Boolean(useReducedMotion())
  const timeOfDay = useTimeOfDay()
  const devanagari = (i18n.language ?? '').startsWith('ne')

  return (
    <div className="si-root" data-tod={timeOfDay}>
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
            <div className="si-card">{children}</div>
          </div>
        </main>
      </div>

      <div className="si-land" aria-hidden="true">
        <SchoolTownScene
          timeOfDay={timeOfDay}
          letters={devanagari ? DEVANAGARI_LETTERS : LATIN_LETTERS}
          devanagari={devanagari}
          reducedMotion={reducedMotion}
          parallax
        />
      </div>
      <div className="si-ground">
        <footer className="si-foot">
          <nav>
            <Link to="/privacy">{t('legal.privacy', 'Privacy')}</Link>
            <Link to="/terms">{t('legal.terms', 'Terms')}</Link>
            <Link to="/security">{t('legal.security', 'Security')}</Link>
          </nav>
        </footer>
      </div>
    </div>
  )
}
