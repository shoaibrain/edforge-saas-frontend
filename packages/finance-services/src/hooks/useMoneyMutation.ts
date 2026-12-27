import { useMutation } from '@tanstack/react-query'

/**
 * Every finance save. TanStack's default holds a save pressed offline and
 * sends it on its own when the connection returns; a finance save goes out
 * when it is pressed, or fails then.
 */
export const useMoneyMutation: typeof useMutation = (options, queryClient) =>
  useMutation({ networkMode: 'always', ...options }, queryClient)
