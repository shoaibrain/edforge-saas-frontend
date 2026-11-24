/**
 * Frame shared by the public auth pages (sign in, password reset): the
 * "school town" scene with the brand and greeting, and the card column with
 * the language switcher and the legal footer. Pages supply the card.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useReducedMotion } from 'framer-motion'
import { Lock } from 'lucide-react'
import { LanguageSwitcher } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import { getTimeOfDay, type TimeOfDay } from '../../lib/greeting'
import { SchoolTownScene } from './sign-in/SchoolTownScene'
import './sign-in/sign-in.css'

const LATIN_LETTERS = ['A', 'B', 'C'] as const
const DEVANAGARI_LETTERS = ['क', 'ख', 'ग'] as const

function useTimeOfDay(): TimeOfDay {
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(getTimeOfDay)
  useEffect(() => {
    const id = window.setInterval(() => setTimeOfDay(getTimeOfDay()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return timeOfDay
}

export function AuthLayout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation('auth')
  const reducedMotion = Boolean(useReducedMotion())
  const timeOfDay = useTimeOfDay()
  const devanagari = (i18n.language ?? '').startsWith('ne')

  return (
    <div className="si-page-bg">
      <div className="si-root">
        <SchoolTownScene
          timeOfDay={timeOfDay}
          letters={devanagari ? DEVANAGARI_LETTERS : LATIN_LETTERS}
          devanagari={devanagari}
          reducedMotion={reducedMotion}
        >
          <Link to="/" className="si-brand" aria-label="EdForge home">
            <svg viewBox="12 8 176 176" aria-hidden="true">
              <defs>
                <linearGradient id="si-brand-gradient" gradientUnits="userSpaceOnUse" x1="32" y1="158" x2="168" y2="34">
                  <stop offset="0" stopColor="#245a6e" />
                  <stop offset="1" stopColor="#45959a" />
                </linearGradient>
              </defs>
              <path
                d="M32 158 L85 52 Q94 34 112 34 L168 34 M100 96 L168 96 M100 158 L168 158"
                fill="none"
                stroke="url(#si-brand-gradient)"
                strokeWidth="17"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="si-brand-word">EdForge</span>
          </Link>
          <div className="si-hello">
            <p className="si-greet">{t(`signInScene.greeting.${timeOfDay}`)}</p>
            <p className="si-tagline">{t('signInScene.tagline', 'Build the school day, one block at a time.')}</p>
            <p className="si-sub">
              {t('signInScene.subtitle', 'Attendance, classes, fees and families in one place, for teachers, parents, students and school staff.')}
            </p>
          </div>
        </SchoolTownScene>

        <main className="si-auth">
          <div className="si-auth-top">
            <LanguageSwitcher />
          </div>

          <div className="si-center">
            <div className="si-card">{children}</div>
          </div>

          <footer className="si-foot">
            <span className="si-lock">
              <Lock aria-hidden="true" />
              <span>{t('secureAuth', 'Secure authentication powered by AWS Cognito')}</span>
            </span>
            <nav>
              <Link to="/privacy">{t('legal.privacy', 'Privacy')}</Link>
              <Link to="/terms">{t('legal.terms', 'Terms')}</Link>
              <Link to="/security">{t('legal.security', 'Security')}</Link>
            </nav>
          </footer>
        </main>
      </div>
    </div>
  )
}
