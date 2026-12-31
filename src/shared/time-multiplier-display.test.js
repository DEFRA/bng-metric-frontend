import {
  finalTimeToTargetText,
  formatTimeMultiplier,
  formatWordedFinalTimeToTarget
} from './time-multiplier-display.js'

describe('formatTimeMultiplier', () => {
  test.each([
    [0.3434151104, '0.343'],
    [0.3197967361, '0.320'],
    [1, '1.000'],
    [0, '0.000'],
    [0.8368287006, '0.837'],
    // Exactly half way rounds away from zero, despite floating-point noise.
    [0.3435, '0.344'],
    [1.0005, '1.001'],
    [-0.0005, '-0.001'],
    [-0.0004, '0.000'],
    [null, ''],
    [Number.NaN, ''],
    ['0.5', '']
  ])('shows %j as %j', (multiplier, expected) => {
    expect(formatTimeMultiplier(multiplier)).toBe(expected)
  })
})

describe('finalTimeToTargetText', () => {
  test('puts the multiplier to 3 decimal places in brackets', () => {
    expect(finalTimeToTargetText('30 years', 0.3434151104)).toBe(
      '30 years (0.343)'
    )
  })

  test('shows the years alone when there is no multiplier', () => {
    expect(finalTimeToTargetText('30 years', undefined)).toBe('30 years')
  })
})

describe('formatWordedFinalTimeToTarget', () => {
  test.each([
    ['30 years (0.3434151104)', '30 years (0.343)'],
    ['30+ years (0.3197967361)', '30+ years (0.320)'],
    ['0 years (1)', '0 years (1.000)'],
    [' 5 years (0.8368287006) ', '5 years (0.837)'],
    ['5 years', '5 years'],
    ['5 years (soon)', '5 years (soon)'],
    ['(0.5)', '(0.5)'],
    ['', ''],
    [null, ''],
    [30, '']
  ])('shows %j as %j', (worded, expected) => {
    expect(formatWordedFinalTimeToTarget(worded)).toBe(expected)
  })
})
