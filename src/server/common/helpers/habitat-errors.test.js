import { describe, expect, test } from 'vitest'

import { postInterventionErrorsPanel } from './habitat-errors.js'

const HEADING = 'Errors'
const UNIT_LOSS =
  'Post-intervention units for this enhanced watercourse must be higher than its baseline units.'

describe('postInterventionErrorsPanel', () => {
  test('lists the unit loss error for an Enhanced watercourse that has one', () => {
    expect(
      postInterventionErrorsPanel('watercourse', {
        retentionCategory: 'Enhanced',
        enhancementUnitLoss: true
      })
    ).toEqual({ heading: HEADING, errors: [UNIT_LOSS] })
  })

  test('reads the intervention however the feature gives it', () => {
    expect(
      postInterventionErrorsPanel('watercourse', {
        retentionCategory: '3. Enhanced',
        enhancementUnitLoss: true
      }).errors
    ).toEqual([UNIT_LOSS])
  })

  test.each([
    ['no unit loss', false],
    ['the error never worked out', undefined],
    ['a value that is not true', 'true']
  ])('lists no error for an Enhanced watercourse with %s', (_name, value) => {
    expect(
      postInterventionErrorsPanel('watercourse', {
        retentionCategory: 'Enhanced',
        enhancementUnitLoss: value
      })
    ).toEqual({ heading: HEADING, errors: [] })
  })

  test.each([
    ['a Created watercourse', 'watercourse', 'Created'],
    ['a Retained watercourse', 'watercourse', 'Retained'],
    ['an Enhanced area habitat', 'habitat', 'Enhanced'],
    ['an Enhanced hedgerow', 'hedgerow', 'Enhanced']
  ])(
    'lists no error for %s, whatever its field says',
    (_name, type, retentionCategory) => {
      expect(
        postInterventionErrorsPanel(type, {
          retentionCategory,
          enhancementUnitLoss: true
        }).errors
      ).toEqual([])
    }
  )

  test('lists no error for no feature', () => {
    expect(
      postInterventionErrorsPanel('watercourse', undefined).errors
    ).toEqual([])
  })
})
