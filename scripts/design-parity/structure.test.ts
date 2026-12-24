import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { landmarks } from './structure.mjs'

// jsdom lays nothing out: every element gets a visible box, so what is under test is which element is read.
const box = Element.prototype.getBoundingClientRect
beforeAll(() => {
  // jsdom leaves opacity unset, which reads as 0.
  document.head.innerHTML = '<style>* { opacity: 1 }</style>'
  Element.prototype.getAnimations = () => []
  Element.prototype.getBoundingClientRect = () => ({ x: 10, y: 10, left: 10, top: 10, right: 210, bottom: 50, width: 200, height: 40, toJSON: () => ({}) })
})
afterAll(() => {
  Element.prototype.getBoundingClientRect = box
})

const STAGE = 'rgb(230, 225, 216)'
const GROUND = 'rgb(242, 239, 233)'
const content = '<header><h1>Receipt</h1></header><a href="#">Share</a>'
const sidebar = '<aside><a href="#">Home</a></aside>'

function read(html: string) {
  document.body.style.backgroundColor = STAGE
  document.body.innerHTML = html
  return landmarks([])
}

describe.each([
  ['a <main>', `<div style="background-color: rgb(1, 2, 3)">${sidebar}<main style="background-color: ${GROUND}">${content}</main></div>`],
  ['no <main>, only #main-content', `<div style="background-color: ${GROUND}">${sidebar}<div><div id="main-content">${content}</div></div></div>`],
])('landmarks on a page with %s', (_shape, html) => {
  it('reads the content, its title, its ground and the frame around it', () => {
    const marks = read(html)
    expect(marks.ground).toEqual([242, 239, 233])
    expect(marks.title).toBeTruthy()
    expect(marks.navLabels).toEqual(['home'])
  })

  it('reads a changed ground as changed', () => {
    expect(read(html.replace(GROUND, 'rgb(225, 235, 255)')).ground).toEqual([225, 235, 255])
  })
})

it('keeps a <main> page on <main>: a painted wrapper is not its ground, and #main-content does not replace it', () => {
  expect(read(`<div style="background-color: ${GROUND}"><main>${content}</main></div>`).ground).toEqual([230, 225, 216])
  expect(read(`<div id="main-content"><h1>Frame</h1><main></main></div>`).title).toBeFalsy()
})
