import { durationText } from './duration-text.js'

describe('durationText', () => {
  test.each([
    [14400, '4 hours'],
    [3600, '1 hour'],
    [86400, '1 day'],
    [172800, '2 days'],
    [5400, '90 minutes'],
    [60, '1 minute'],
    [90, '90 seconds'],
    [1, '1 second']
  ])('gives %i seconds as %s', (seconds, text) => {
    expect(durationText(seconds)).toBe(text)
  })
})
