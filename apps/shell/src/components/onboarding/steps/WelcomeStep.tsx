/* eslint-disable edforge-design-system/no-arbitrary-tailwind-values -- allow-arbitrary-spacing: fixed px so only the text grows at large text sizes */
/**
 * Step 0: Welcome — Greeting + Get Started button
 */

import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { useShell } from '../../../lib/shell-context'
import type { OnboardingStepProps } from '../onboarding.types'

const FEATURE_PILLS = [
  'School Setup',
  'Academic Calendar',
  'Team Invites',
  'Regional Settings',
]

export function WelcomeStep({ onNext }: OnboardingStepProps) {
  const { user } = useShell()
  const firstName = user?.displayName || user?.name?.split(' ')[0] || 'there'

  // Allow Enter key to proceed
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter') onNext()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onNext])

  return (
    <div className="flex flex-col items-center text-center py-12 relative">
      {/* Subtle radial gradient backdrop */}
      <div
        // allow-presentation-style: decorative one-off radial-gradient backdrop (no token equivalent)
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at 50% 20%, rgb(var(--tint) / 0.08) 0%, transparent 60%)',
        }}
      />

      {/* Logo with mount animation */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.1 }}
        className="w-16 h-16 rounded-2xl bg-[rgb(var(--tint))] flex items-center justify-center mb-8 shadow-lg relative z-10"
      >
        <span className="text-[rgb(var(--on-tint))] font-bold text-2xl">E</span>
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="text-3xl font-bold text-[rgb(var(--text-primary))] mb-3 relative z-10"
      >
        Set up your school, {firstName}
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className="text-base text-[rgb(var(--text-secondary))] mb-2 max-w-sm relative z-10"
      >
        A few short steps get your school ready to use.
      </motion.p>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.4 }}
        className="text-xs text-[rgb(var(--text-tertiary))] mb-5 relative z-10"
      >
        5 steps &middot; about 5 minutes
      </motion.p>

      {/* Feature preview pills */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.5 }}
        className="flex flex-wrap justify-center gap-2 mb-10 relative z-10"
      >
        {FEATURE_PILLS.map((pill) => (
          <span
            key={pill}
            className="text-xs px-3 py-1 rounded-full border font-medium text-[rgb(var(--text-secondary))] border-[rgb(var(--border-primary))] bg-[rgb(var(--background-tertiary))]"
          >
            {pill}
          </span>
        ))}
      </motion.div>

      <motion.button
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.6 }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onNext}
        className="px-[32px] py-3 rounded-full bg-[rgb(var(--tint))] hover:bg-[rgb(var(--tint-hover))]  dark: text-[rgb(var(--on-tint))] font-semibold text-base transition-colors hover:shadow-lg relative z-10"
      >
        Get Started
      </motion.button>
    </div>
  )
}
