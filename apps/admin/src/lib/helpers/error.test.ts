import { describe, expect, it } from 'vitest'
import { getErrorMessage } from './error'

describe('getErrorMessage', () => {
  it('returns the message of an Error', () => {
    const error = new Error('boom')

    const message = getErrorMessage(error, 'fallback')

    expect(message).toBe('boom')
  })

  it.each([new Error(''), 'boom', null, undefined])('returns the fallback for %o', (error) => {
    const fallback = 'fallback'

    const message = getErrorMessage(error, fallback)

    expect(message).toBe(fallback)
  })
})
