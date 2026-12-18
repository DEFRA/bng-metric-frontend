import { describe, it, expect } from 'vitest'

import {
  featureRetentionCategory,
  interventionDisplay,
  normaliseRetentionCategory
} from './retention.js'

describe('normaliseRetentionCategory', () => {
  it.each([
    ['Retained', 'Retained'],
    ['Created', 'Created'],
    ['  Enhanced  ', 'Enhanced']
  ])('normalises %j to %j', (raw, expected) => {
    expect(normaliseRetentionCategory(raw)).toBe(expected)
  })

  it.each([[null], [undefined], [''], ['   '], [42]])(
    'returns null for %j',
    (raw) => {
      expect(normaliseRetentionCategory(raw)).toBeNull()
    }
  )
})

describe('interventionDisplay', () => {
  it('shows the raw category', () => {
    expect(interventionDisplay('Retained')).toBe('Retained')
  })

  it('defaults to Retained when the feature carries no category', () => {
    expect(interventionDisplay(undefined)).toBe('Retained')
  })
})

describe('featureRetentionCategory', () => {
  test('reads the category at the feature root, normalised', () => {
    expect(featureRetentionCategory({ retentionCategory: 'Retained' })).toBe(
      'Retained'
    )
  })

  test('falls back to a category stored under baseline by an older import', () => {
    expect(
      featureRetentionCategory({
        baseline: { retentionCategory: 'Enhanced' }
      })
    ).toBe('Enhanced')
  })

  test('prefers the root over baseline', () => {
    expect(
      featureRetentionCategory({
        retentionCategory: 'Created',
        baseline: { retentionCategory: 'Retained' }
      })
    ).toBe('Created')
  })

  test.each([
    ['a nested Lost row', { baseline: { retentionCategory: 'Lost' } }],
    ['no category at all', { baseline: {} }],
    ['no feature', undefined]
  ])('is null for %s', (_label, feature) => {
    expect(featureRetentionCategory(feature)).toBeNull()
  })
})
