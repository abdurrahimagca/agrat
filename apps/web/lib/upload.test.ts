import { afterEach, beforeEach, expect, jest, test } from 'bun:test'
import type { Destination } from './api'

/** Stands in for the browser's own, and lets a test decide what the network does. */
class FakeRequest {
  static last: FakeRequest
  upload: { onprogress?: (e: { loaded: number; total: number }) => void; onload?: () => void } = {}
  onloadend?: () => void
  status = 0
  aborted = false
  constructor() {
    FakeRequest.last = this
  }
  open() {}
  send() {}
  abort() {
    this.aborted = true
    this.onloadend?.()
  }
  answer(status: number) {
    this.status = status
    this.onloadend?.()
  }
}

Object.assign(globalThis, { location: { origin: 'http://localhost' }, XMLHttpRequest: FakeRequest })
const { uploadFile } = await import('./upload')

const to: Destination = { space_id: 's', area: 'inbox', parent_id: null }

function start() {
  const controller = new AbortController()
  const sent: number[] = []
  let result = 'pending'
  const done = uploadFile(new File(['x'], 'x.txt'), to, { onprogress: (part) => sent.push(part), signal: controller.signal })
    .then(() => (result = 'uploaded'))
    .catch(() => (result = 'failed'))
  return { request: FakeRequest.last, controller, sent, done, result: () => result }
}

beforeEach(() => void jest.useFakeTimers())
afterEach(() => void jest.useRealTimers())

test('a slow upload goes on for as long as something moves', async () => {
  const { request, sent, done, result } = start()
  for (const loaded of [10, 20, 30]) {
    jest.advanceTimersByTime(29_000)
    request.upload.onprogress!({ loaded, total: 100 })
  }
  expect(request.aborted).toBe(false)
  request.upload.onload!()
  request.answer(201)
  await done
  expect(result()).toBe('uploaded')
  expect(sent).toEqual([0.1, 0.2, 0.3, 1])
})

test('an upload that stops moving is given up', async () => {
  const { request, done, result } = start()
  request.upload.onprogress!({ loaded: 38, total: 100 })
  jest.advanceTimersByTime(30_000)
  await done
  expect(result()).toBe('failed')
})

test('the server gets longer to finish once everything is sent', async () => {
  const { request, done, result } = start()
  request.upload.onload!()
  jest.advanceTimersByTime(170_000)
  expect(request.aborted).toBe(false)
  jest.advanceTimersByTime(10_000)
  await done
  expect(result()).toBe('failed')
})

test('it can be cancelled, and any answer but "created" is a failure', async () => {
  const cancelled = start()
  cancelled.controller.abort()
  await cancelled.done
  expect([cancelled.request.aborted, cancelled.result()]).toEqual([true, 'failed'])

  const refused = start()
  refused.request.answer(413)
  await refused.done
  expect(refused.result()).toBe('failed')
})
