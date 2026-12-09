/**
 * An image the API serves behind sign-in, as an object URL (#1628 R4B-6/7).
 * The bytes are cached by path, and the path carries `?v=`, so a changed
 * image is a new read and an unchanged one is never read twice. Each mount
 * makes its own object URL and revokes it on unmount. Null while loading,
 * when there is no path, or when the read failed (a 404 `SCHOOL_LOGO_NOT_FOUND`
 * included): the caller shows its fallback.
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGetImage } from '@edforge/api-client'

export const apiImageKey = (path: string) => ['api-image', path] as const

export function useApiImage(path: string | null | undefined): string | null {
  const read = useQuery({
    queryKey: apiImageKey(path ?? ''),
    queryFn: () => apiGetImage(path!),
    enabled: !!path,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  })
  const blob = read.data
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob || !blob.type.startsWith('image/')) {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url
}
