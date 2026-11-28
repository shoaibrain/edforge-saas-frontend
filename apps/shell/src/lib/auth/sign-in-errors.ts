/**
 * Maps Amplify / Cognito sign-in failures to copy people can act on.
 *
 * Amplify v6 surfaces Cognito errors with the exception name on `error.name`;
 * older paths only include it in the message, so both are checked.
 */

type Translate = (key: string, fallback: string) => string

function errorName(err: unknown): string {
  return (err as { name?: string } | null)?.name ?? ''
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : ''
}

/** True when `err` is the Cognito exception `code` (by name or message). */
export function isCognitoError(err: unknown, code: string): boolean {
  return errorName(err) === code || errorText(err).includes(code)
}

/**
 * The post-authentication trigger refuses an organization admin without
 * two-step once the admin two-step date has passed (D5). Cognito reports a
 * trigger refusal as UserLambdaValidationException, with the trigger's
 * message inside; the trigger's exact text isn't pinned here, so any mention
 * of two-step or MFA in it counts.
 */
export function isAdminTwoStepRefusal(err: unknown): boolean {
  return isCognitoError(err, 'UserLambdaValidationException') && /mfa|two.?step|two.?factor|multi.?factor|totp/i.test(errorText(err))
}

export function signInErrorMessage(err: unknown, t: Translate): string {
  if (isAdminTwoStepRefusal(err)) {
    return t(
      'settings:security.page.adminTwoStepRequired',
      'Organization admins need two-step sign-in, and it isn’t set up on your account. Ask another organization admin or EdForge support to help you set it up.',
    )
  }
  if (isCognitoError(err, 'NotAuthorizedException')) {
    return /attempts exceeded/i.test(errorText(err))
      ? t('tooManyAttempts', 'Too many attempts. Please try again later.')
      : t('invalidCredentials', 'Incorrect email or password.')
  }
  if (isCognitoError(err, 'UserNotFoundException') || /incorrect username or password/i.test(errorText(err))) {
    // Same message as a wrong password, so the form never reveals which emails have accounts.
    return t('invalidCredentials', 'Incorrect email or password.')
  }
  if (isCognitoError(err, 'UserNotConfirmedException')) {
    return t('userNotConfirmed', 'Your account has not been confirmed. Please contact your administrator.')
  }
  if (isCognitoError(err, 'PasswordResetRequiredException')) {
    return t('passwordResetRequired', 'Your password needs to be reset. Use “Forgot your password?” to choose a new one.')
  }
  if (isCognitoError(err, 'LimitExceededException') || isCognitoError(err, 'TooManyRequestsException')) {
    return t('tooManyAttempts', 'Too many attempts. Please try again later.')
  }
  return t('signInGenericError', 'We couldn’t sign you in. Please try again.')
}

/** Copy for failures of the password-reset calls (send code, confirm). */
export function resetErrorMessage(err: unknown, t: Translate): string {
  if (isCognitoError(err, 'LimitExceededException') || isCognitoError(err, 'TooManyRequestsException')) {
    return t('tooManyAttempts', 'Too many attempts. Please try again later.')
  }
  if (isCognitoError(err, 'CodeMismatchException')) {
    return t('invalidCode', 'Invalid verification code. Please check and try again.')
  }
  if (isCognitoError(err, 'ExpiredCodeException')) {
    return t('codeExpired', 'Verification code expired. Request a new one.')
  }
  if (isCognitoError(err, 'InvalidPasswordException')) {
    return t('invalidPasswordPolicy', 'New password does not meet requirements.')
  }
  return t('forgotPasswordGenericError', 'Something went wrong. Please try again.')
}
