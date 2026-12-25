// Grade 8 B's classroom posts and comments are served in the published shapes.
import { classroomStreamSchema, streamCommentListSchema } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { classByKey } from '../fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'

const handlers = sampleSchoolHandlers({ persona: 'admin' })
const read = async (path: string) => (await getResponse(handlers, new Request(`http://localhost/api/academics/sections/${path}`), { baseUrl: 'http://localhost' }))!.json()

describe("Grade 8 B's classroom posts", () => {
  it('serves this week’s posts, newest first, and the comments under the homework', async () => {
    const stream = classroomStreamSchema.parse(await read(`${classByKey('8B').id}/stream`))
    expect(stream.items.map((p) => p.postedAt)).toEqual([...stream.items.map((p) => p.postedAt)].sort().reverse())
    const homework = stream.items[0]
    const comments = streamCommentListSchema.parse(await read(`${classByKey('8B').id}/stream/classwork/${homework.postId}/comments`))
    expect(comments.items).toHaveLength(homework.commentCount)
  })

  it('has nothing for a classroom the story says nothing about', async () => {
    expect(classroomStreamSchema.parse(await read(`${classByKey('8A').id}/stream`)).items).toEqual([])
  })
})
