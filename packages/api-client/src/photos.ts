/**
 * Photos and logos the API serves behind sign-in (#1628 R4B-6/7). An <img src>
 * cannot send the token, so `useApiImage` reads the image as a blob and hands
 * back an object URL; `rowPhotoPath` asks for the 96px copy that rows, menus
 * and circles up to 96px show.
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiGetImage } from './index'

const apiImageKey = (path: string) => ['api-image', path] as const

/**
 * The bytes are cached by path, and the path carries `?v=`, so a changed
 * image is a new read and an unchanged one is never read twice. Each mount
 * makes its own object URL and revokes it on unmount. Null while loading,
 * when there is no path, or when the read failed (a 404 `SCHOOL_LOGO_NOT_FOUND`
 * included): the caller shows its fallback.
 */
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

const API_PHOTO_PATH = /^\/(users|staff)\/[^/?#]+\/photo(\?|$)/

/**
 * The 96px copy of a photo the API serves (`/users/{id}/photo?v=…`,
 * `/staff/{id}/photo?v=…`): `?size=96`, which falls back to the full photo
 * when there is no copy. Only the API's own photo paths change; an absolute
 * or signed URL is returned as it came, since a new query part would break
 * its signature.
 */
export function rowPhotoPath(path: string | null | undefined): string | undefined {
  if (!path) return undefined
  if (!API_PHOTO_PATH.test(path)) return path
  const [base, query = ''] = path.split('?')
  const params = new URLSearchParams(query)
  params.set('size', '96')
  return `${base}?${params.toString()}`
}
