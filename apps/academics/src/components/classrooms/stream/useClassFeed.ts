/**
 * The posts of one class, newest first: the page's classroom and the sibling
 * subject classrooms the reader may see, read side by side. The stream and
 * Coming up share this one read. A sibling the server refuses is not this
 * reader's; one that fails is said to have failed.
 */

import { useInfiniteQuery } from '@tanstack/react-query'
import { apiGet, type RoleContext } from '@edforge/api-client'
import { readApiError, retryTransient } from '@edforge/api-client/errors'
import { metaFor, seg } from '@edforge/api-client/hooks'
import type { StreamPostDto } from '@aibrains/shared-types'

export type ClassPost = StreamPostDto & { sectionId: string }

type Ask = [sectionId: string, cursor: string | undefined]

interface Part {
  sectionId: string
  items: StreamPostDto[]
  nextCursor?: string
  failed?: boolean
}

const retry = retryTransient(2)

/** One list from the parts, holding back what an unread page could still come before. */
export function mergeFeed(pages: readonly Part[][]): ClassPost[] {
  const read = new Map<string, { oldest: string; more: boolean }>()
  for (const part of pages.flat()) {
    if (part.failed) continue
    const oldest = part.items.at(-1)?.postedAt ?? read.get(part.sectionId)?.oldest ?? ''
    read.set(part.sectionId, { oldest, more: !!part.nextCursor })
  }
  const floor = [...read.values()].filter((s) => s.more).map((s) => s.oldest).sort().at(-1) ?? ''
  const posts = new Map<string, ClassPost>()
  for (const part of pages.flat()) {
    for (const post of part.items) {
      // A notice aimed at the grade is in every classroom's stream; a diary note is one per classroom and day.
      const key = post.kind === 'diary' ? `${part.sectionId}:${post.postId}` : `${post.kind}:${post.postId}`
      if (!posts.has(key)) posts.set(key, { ...post, sectionId: part.sectionId })
    }
  }
  return [...posts.values()].filter((p) => p.postedAt >= floor).sort((a, b) => b.postedAt.localeCompare(a.postedAt))
}

export function useClassFeed(schoolId: string, sectionId: string, siblings: readonly string[] = [], { role, enabled = true }: { role?: RoleContext; enabled?: boolean } = {}) {
  const others = siblings.filter((id) => id !== sectionId).sort()
  const query = useInfiniteQuery({
    // Under the classroom's own stream key, so a post or a comment there reads this again.
    queryKey: ['class-stream', schoolId, sectionId, 'feed', others.join(), role ?? null],
    queryFn: ({ pageParam }) =>
      Promise.all(
        pageParam.map(async ([id, cursor]): Promise<Part> => {
          try {
            const page = await apiGet<{ items: StreamPostDto[]; nextCursor?: string }>(`/academics/sections/${seg(id)}/stream`, cursor ? { schoolId, cursor } : { schoolId }, metaFor(role))
            return { sectionId: id, items: page.items, nextCursor: page.nextCursor }
          } catch (error) {
            if (id === sectionId) throw error
            return { sectionId: id, items: [], failed: readApiError(error).status !== 403 }
          }
        }),
      ),
    initialPageParam: [sectionId, ...others].map((id): Ask => [id, undefined]),
    getNextPageParam: (last) => {
      const next = last.flatMap((p): Ask[] => (p.nextCursor ? [[p.sectionId, p.nextCursor]] : []))
      return next.length > 0 ? next : undefined
    },
    enabled: enabled && !!schoolId && !!sectionId,
    staleTime: 60 * 1000,
    retry,
  })
  const pages = query.data?.pages ?? []
  const posts = query.data ? mergeFeed(pages) : []
  return {
    state: query.data ? ('ready' as const) : query.isError || query.fetchStatus === 'paused' ? ('failed' as const) : ('loading' as const),
    posts,
    /** A sibling classroom's posts did not come. */
    partial: pages.flat().some((p) => p.failed),
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage()
    },
    refetch: () => void query.refetch(),
  }
}
