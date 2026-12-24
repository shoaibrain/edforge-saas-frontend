/**
 * The class page: classwork, notices and diary notes in one list, newest
 * first, with the comments under each. The server says who may comment.
 */
import { apiDelete, apiGet, apiPost, apiPut, type RoleContext } from '../../index'
import { given, metaFor, seg, useKindPages, useKindWrite, withSchool, type Access, type Id, type ListPage } from './read'
import type { StreamCommentDto, StreamPostDto, StreamPostKind } from '@aibrains/shared-types'

export interface PostRef {
  kind: StreamPostKind
  postId: string
}

export const streamKeys = {
  posts: (schoolId: Id, sectionId: Id, role?: string) => ['class-stream', schoolId, sectionId, 'posts', role ?? null] as const,
  comments: (schoolId: Id, sectionId: Id, post: PostRef | undefined, role?: string) => ['class-stream', schoolId, sectionId, 'comments', post?.kind, post?.postId, role ?? null] as const,
}

const base = (sectionId: Id) => `/academics/sections/${seg(sectionId ?? '')}/stream`
const commentsOf = (sectionId: Id, post?: PostRef) => `${base(sectionId)}/${post?.kind}/${seg(post?.postId ?? '')}/comments`
const touched = (schoolId: Id, sectionId: Id) => [['class-stream', schoolId, sectionId]]

async function page<Row>(path: string, params: object, role?: RoleContext): Promise<ListPage<Row>> {
  const { items, nextCursor } = await apiGet<{ items: Row[]; nextCursor?: string }>(path, given(params), metaFor(role))
  return { items, hasMore: !!nextCursor, lastEvaluatedKey: nextCursor }
}

export function useClassPosts(schoolId: Id, sectionId: Id, { canRead, role }: Access = {}) {
  return useKindPages({
    queryKey: streamKeys.posts(schoolId, sectionId, role),
    fetch: (cursor) => page<StreamPostDto>(base(sectionId), { schoolId, cursor }, role),
    ready: !!schoolId && !!sectionId, canRead, awaitsRelease: true,
  })
}

export function usePostComments(schoolId: Id, sectionId: Id, post: PostRef | undefined, { canRead, role }: Access = {}) {
  return useKindPages({
    queryKey: streamKeys.comments(schoolId, sectionId, post, role),
    fetch: (cursor) => page<StreamCommentDto>(commentsOf(sectionId, post), { schoolId, cursor }, role),
    ready: !!schoolId && !!sectionId && !!post, canRead, awaitsRelease: true,
  })
}

export function useAddComment(schoolId: Id, sectionId: Id, post: PostRef, role?: RoleContext) {
  return useKindWrite((text: string) => apiPost<StreamCommentDto>(withSchool(commentsOf(sectionId, post), schoolId ?? ''), { text }, metaFor(role)), touched(schoolId, sectionId))
}

/** Takes back a comment the person wrote themselves. */
export function useDeleteComment(schoolId: Id, sectionId: Id, post: PostRef, role?: RoleContext) {
  return useKindWrite((commentId: string) => apiDelete<void>(withSchool(`${commentsOf(sectionId, post)}/${seg(commentId)}`, schoolId ?? ''), metaFor(role)), touched(schoolId, sectionId))
}

/** A school leader hides a comment from everyone else, or shows it again. */
export function useHideComment(schoolId: Id, sectionId: Id, post: PostRef) {
  return useKindWrite(
    ({ commentId, hidden }: { commentId: string; hidden: boolean }) => apiPut<StreamCommentDto>(withSchool(`${commentsOf(sectionId, post)}/${seg(commentId)}/visibility`, schoolId ?? ''), { hidden }, metaFor('Staff')),
    touched(schoolId, sectionId),
  )
}
