import {
  appliedDifficultyDisplay,
  createdAreaDerived
} from './created-area-details.js'
import { creationReference } from '../server/post-intervention-habitat-details/created-area-test-fixtures.js'

const values = {
  broadHabitat: 'Grassland',
  habitatType: 'Modified grassland',
  condition: 'Good',
  advanceYears: '0',
  delayYears: '0'
}

describe('Created area derived fields', () => {
  test.each([
    [{ advanceYears: '', delayYears: '0' }, ''],
    [{ advanceYears: '0', delayYears: '' }, ''],
    [{ advanceYears: '2', delayYears: '3' }, ''],
    [{ advanceYears: '0', delayYears: '30+' }, '30+ years (0.3197967361)'],
    [{ advanceYears: '30+', delayYears: '0' }, '0 years (1)']
  ])('calculates timing for %j', (timing, expected) => {
    expect(
      createdAreaDerived(creationReference, { ...values, ...timing })
        .finalTimeToTargetDisplay
    ).toBe(expected)
  })

  test('30+ statutory time keeps the overflow bucket until there is an advance', () => {
    const reference = structuredClone(creationReference)
    reference.habitatTypes[0].conditions[0].years = '30+'
    reference.timeMultipliers['29'] = 0.3558705807
    expect(createdAreaDerived(reference, values).finalTimeToTargetDisplay).toBe(
      '30+ years (0.3197967361)'
    )
    expect(
      createdAreaDerived(reference, { ...values, advanceYears: '1' })
        .finalTimeToTargetDisplay
    ).toBe('29 years (0.3558705807)')
  })

  test.each([
    ['Poor', 'Poor to Good - 7 years'],
    ['N/A', 'Good - 7 years'],
    ['N/A - Other', 'Good - 7 years'],
    ['', 'Good - 7 years']
  ])('retains the baseline wording for %s', (baseline, expected) => {
    expect(
      createdAreaDerived(creationReference, values, baseline)
        .standardTimeToTargetDisplay
    ).toBe(expected)
  })

  test('cleared habitat type clears every derived value', () => {
    const result = createdAreaDerived(creationReference, {
      ...values,
      habitatType: ''
    })
    expect(Object.values(result)).toEqual(['', '', '', '', ''])
  })
})

describe('applied difficulty', () => {
  // Medium until 5 years in advance, then Low, as the backend gives Hazel
  // scrub created to Moderate.
  function withSteps() {
    const reference = structuredClone(creationReference)
    reference.habitatTypes[0].difficulty = 'Medium'
    reference.habitatTypes[0].conditions[0].difficultySteps = [
      { fromAdvanceYears: 0, difficulty: 'Medium', difficultyMultiplier: 0.67 },
      { fromAdvanceYears: 5, difficulty: 'Low', difficultyMultiplier: 1 }
    ]
    return reference
  }

  test.each([
    ['0', '0', 'Medium (×0.67)'],
    ['4', '0', 'Medium (×0.67)'],
    ['5', '0', 'Low (×1)'],
    ['30+', '0', 'Low (×1)'],
    ['0', '10', 'Medium (×0.67)'],
    ['5', '10', ''],
    ['', '0', '']
  ])(
    'for an advance of %s and a delay of %s is %s',
    (advanceYears, delayYears, expected) => {
      const derived = createdAreaDerived(withSteps(), {
        ...values,
        advanceYears,
        delayYears
      })
      expect(derived.appliedDifficultyMultiplierDisplay).toBe(expected)
      expect(derived.standardDifficultyDisplay).toBe('Medium')
    }
  )

  test('is not shown before a target condition is chosen', () => {
    expect(
      createdAreaDerived(withSteps(), { ...values, condition: '' })
        .appliedDifficultyMultiplierDisplay
    ).toBe('')
  })

  test('is not shown for a reference without steps', () => {
    const reference = structuredClone(creationReference)
    delete reference.habitatTypes[0].conditions[0].difficultySteps
    expect(
      createdAreaDerived(reference, values).appliedDifficultyMultiplierDisplay
    ).toBe('')
  })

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
