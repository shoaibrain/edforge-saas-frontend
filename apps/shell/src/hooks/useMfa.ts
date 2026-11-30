/**
 * Two-step sign-in (TOTP) for the signed-in user, straight from Cognito
 * through Amplify. The user record's `mfaEnabled` is not kept in step with
 * Cognito, so the state is read here and nowhere else.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { confirmTotpSetup, disableTotp, getMfaPreference, startTotpSetup } from '@edforge/auth'

export const mfaKeys = {
  preference: ['mfa', 'preference'] as const,
  setup: (accountName: string) => ['mfa', 'totp-setup', accountName] as const,
}

export function useMfaPreference(enabled = true) {
  return useQuery({
    queryKey: mfaKeys.preference,
    queryFn: getMfaPreference,
    enabled,
    staleTime: 60 * 1000,
    retry: false,
  })
}

export function isTotpOn(preference: { enabled: string[] } | undefined): boolean {
  return preference?.enabled.includes('TOTP') ?? false
}

/** A new secret for each open of the setup dialog: Cognito keeps only the latest one, so it is never cached. */
export function useTotpSetup(accountName: string, enabled = true) {
  return useQuery({
    queryKey: mfaKeys.setup(accountName),
    queryFn: () => startTotpSetup(accountName),
    enabled,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
}

export function useConfirmTotp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: confirmTotpSetup,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mfaKeys.preference }),
  })
}

export function useDisableTotp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: disableTotp,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: mfaKeys.preference }),
  })
}
