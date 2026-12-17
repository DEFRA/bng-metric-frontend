import { describe, expect, test, vi } from 'vitest'

import { hasFlash } from './has-flash.js'

const KEY = 'someMessage'

function requestWithFlash(flash) {
  return { yar: { get: vi.fn().mockReturnValue(flash), flash: vi.fn() } }
}

describe('hasFlash', () => {
  test('is true when the session holds a message under the key', () => {
    const request = requestWithFlash({ [KEY]: [{ text: 'saved' }] })

    expect(hasFlash(request, KEY)).toBe(true)
    expect(request.yar.get).toHaveBeenCalledWith('_flash')
    expect(request.yar.flash).not.toHaveBeenCalled()
  })

  test('is false when the key has no messages', () => {
    expect(hasFlash(requestWithFlash({ [KEY]: [] }), KEY)).toBe(false)
  })

  test('is false when only another key has messages', () => {
    expect(hasFlash(requestWithFlash({ other: ['x'] }), KEY)).toBe(false)
  })

  test('is false when the session has no flash messages', () => {
    expect(hasFlash(requestWithFlash(undefined), KEY)).toBe(false)
  })

  test('is false when the request has no session', () => {
    expect(hasFlash({}, KEY)).toBe(false)
  })
})
