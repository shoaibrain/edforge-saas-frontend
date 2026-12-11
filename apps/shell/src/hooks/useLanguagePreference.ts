import { useCallback, useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { normalizePlatformLanguage, useTranslation, type SupportedLanguage } from '@edforge/i18n'
import { useAuthStore } from '@/stores/auth.store'
import { useShell } from '@/lib/shell-context'
import { usersService, type UserPreferences } from '@/services/users.service'
import {
  deviceLanguage,
  preferencesKey,
  resolveSignInLanguage,
  savedLanguage,
  setDeviceLanguage,
} from '@/lib/settings/language'

export function usePreferencesQuery() {
  const userId = useAuthStore((s) => s.user?.id)
  return useQuery<UserPreferences>({
    queryKey: preferencesKey(userId),
    queryFn: () => usersService.getPreferences(userId!),
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

/** Applies the sign-in language once per person per page load (lib/settings/language.ts). */
export function useSignInLanguage(): void {
  const userId = useAuthStore((s) => s.user?.id)
  const { workspaceSettings, isBootstrapping } = useShell()
  const { i18n } = useTranslation()
  const preferences = usePreferencesQuery()
  const applied = useRef<string | null>(null)

  useEffect(() => {
    if (!userId || isBootstrapping || preferences.isPending || applied.current === userId) return
    applied.current = userId
    const saved = preferences.data?.language
    const language = resolveSignInLanguage({
      saved,
      device: deviceLanguage(),
      workspace: workspaceSettings?.defaultLocale,
      browser: typeof navigator === 'undefined' ? undefined : navigator.languages,
    })
    if (savedLanguage(saved)) setDeviceLanguage(language)
    if (normalizePlatformLanguage(i18n.language) !== language) void i18n.changeLanguage(language)
  }, [userId, isBootstrapping, preferences.isPending, preferences.data, workspaceSettings?.defaultLocale, i18n])
}

/**
 * Switches the language now, on this device, and saves it to the person's
 * account (edforge#1540). If the save fails the device keeps the choice and
 * the person is told. `onSaved` runs only once the server has it.
 */
export function useSaveLanguage(): (language: SupportedLanguage, onSaved?: () => void) => void {
  const userId = useAuthStore((s) => s.user?.id)
  const queryClient = useQueryClient()
  const { i18n, t } = useTranslation('nav')
  const save = useMutation({
    mutationFn: (language: SupportedLanguage) => usersService.updatePreferences(userId!, { language }),
    onSuccess: (preferences) => queryClient.setQueryData(preferencesKey(userId), preferences),
    onError: () => toast.info(t('userMenu.languageSaveFailed')),
  })
  const { mutate } = save
  return useCallback(
    (language: SupportedLanguage, onSaved?: () => void) => {
      setDeviceLanguage(language)
      void i18n.changeLanguage(language)
      if (userId) mutate(language, { onSuccess: () => onSaved?.() })
    },
    [i18n, userId, mutate],
  )
}

/**
 * Switches the language on a signed-out page (sign in, password reset): this
 * device only. Nobody is signed in, so it never saves to an account; the
 * device choice is what useSignInLanguage starts from after sign-in.
 */
export function useSignedOutLanguage(): (language: SupportedLanguage) => void {
  const { i18n } = useTranslation()
  return useCallback(
    (language: SupportedLanguage) => {
      setDeviceLanguage(language)
      if (normalizePlatformLanguage(i18n.language) !== language) void i18n.changeLanguage(language)
    },
    [i18n],
  )
}
