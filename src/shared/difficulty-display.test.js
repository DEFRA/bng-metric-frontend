import { appliedDifficultyDisplay } from './difficulty-display.js'

describe('appliedDifficultyDisplay', () => {
  test.each([
    ['Low', 1, 'Low (×1)'],
    ['Medium', 0.67, 'Medium (×0.67)'],
    ['High', null, 'High'],
    [null, 1, ''],
    ['', 1, ''],
    [{ level: 'Low' }, 1, '']
  ])(
    'shows %j with multiplier %j as %j',
    (difficulty, multiplier, expected) => {
      expect(appliedDifficultyDisplay(difficulty, multiplier)).toBe(expected)
    }
  )
})
