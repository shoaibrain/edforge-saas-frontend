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
      className="fixed top-0.5 left-0 right-0 z-40 h-fixed-56 flex items-center justify-between gap-fixed-8 px-fixed-24 backdrop-blur bg-[rgba(var(--bg-primary),0.85)]"
    >
      {/* Logo */}
      <div className="flex items-center gap-fixed-8">
        <div className="w-fixed-28 h-fixed-28 rounded-lg bg-[rgb(var(--tint))] flex items-center justify-center">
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
