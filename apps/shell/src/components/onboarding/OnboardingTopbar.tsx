/* eslint-disable edforge-design-system/no-arbitrary-tailwind-values -- allow-arbitrary-spacing: fixed px so only the text grows at large text sizes */
/**
 * OnboardingTopbar — Fixed topbar with logo and step indicator.
 */

interface OnboardingTopbarProps {
  currentStep: number
  totalSteps: number
}

export function OnboardingTopbar({ currentStep, totalSteps }: OnboardingTopbarProps) {
  const showStepIndicator = currentStep > 0 && currentStep < totalSteps - 1

  return (
    <div
      className="fixed top-0.5 left-0 right-0 z-40 h-[56px] flex items-center justify-between gap-[8px] px-[24px] backdrop-blur bg-[rgba(var(--bg-primary),0.85)]"
    >
      {/* Logo */}
      <div className="flex items-center gap-[8px]">
        <div className="w-[28px] h-[28px] rounded-lg bg-[rgb(var(--tint))] flex items-center justify-center">
          <span className="text-[rgb(var(--on-tint))] font-bold text-xs">E</span>
        </div>
        <span className="text-sm font-semibold text-[rgb(var(--text-primary))]">EdForge</span>
      </div>

      {/* Step indicator */}
      {showStepIndicator && (
        <span className="text-xs leading-none text-right text-[rgb(var(--text-tertiary))]">
          Step {currentStep} of {totalSteps - 2}
        </span>
      )}
    </div>
  )
}
