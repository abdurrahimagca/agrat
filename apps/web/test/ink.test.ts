import { expect, test } from 'bun:test'
import { sample, touches, type Stroke } from '../src/lib/ink'

test('points are normalized and clamped when a captured pointer leaves its page', () => {
  expect(sample({ clientX: 110, clientY: -5, pressure: .4 } as PointerEvent,
    { left: 10, top: 0, width: 200, height: 100 } as DOMRect)).toEqual([.5,0,.4])
})

test('eraser handles strokes sampled sparsely, dots and off-segment misses', () => {
  const box = { page:1, left:0, top:0, width:500, height:600 }
  const stroke: Stroke = { surface:'page', width:.004, points:[[0,0,.4],[.5,.5,.8]] }
  expect(touches(stroke, [.25,.25,1], box)).toBe(true)
  expect(touches(stroke, [.9,.9,1], box)).toBe(false)
  stroke.points.pop()
  expect(touches(stroke, [.01,0,1], box)).toBe(true)
})
