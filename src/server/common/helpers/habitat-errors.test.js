import { describe, expect, test } from 'vitest'

import {
  postInterventionErrorsPanels,
  postInterventionHabitatErrors
} from './habitat-errors.js'

const HEADING = 'Invalid enhancement'
const UNIT_LOSS =
  'Post-intervention units for this watercourse are lower than its baseline units, making the enhancement invalid. You must fix this before submitting your metric.'

describe('postInterventionErrorsPanels', () => {
  test('lists the unit loss error under its own heading for an Enhanced watercourse that has one', () => {
    expect(
      postInterventionErrorsPanels('watercourse', {
        retentionCategory: 'Enhanced',
        enhancementUnitLoss: true
      })
    ).toEqual([{ heading: HEADING, errors: [UNIT_LOSS] }])
  })

  test('reads the intervention however the feature gives it', () => {
    expect(
      postInterventionErrorsPanels('watercourse', {
        retentionCategory: '3. Enhanced',
        enhancementUnitLoss: true
      })
    ).toEqual([{ heading: HEADING, errors: [UNIT_LOSS] }])
  })

  test.each([
    ['no unit loss', false],
    ['the error never worked out', undefined],
    ['a value that is not true', 'true']
  ])('gives no panel for an Enhanced watercourse with %s', (_name, value) => {
    expect(
      postInterventionErrorsPanels('watercourse', {
        retentionCategory: 'Enhanced',
        enhancementUnitLoss: value
      })
    ).toEqual([])
  })

  test.each([
    ['a Created watercourse', 'watercourse', 'Created'],
    ['a Retained watercourse', 'watercourse', 'Retained'],
    ['an Enhanced area habitat', 'habitat', 'Enhanced'],
    ['an Enhanced hedgerow', 'hedgerow', 'Enhanced']
  ])(
    'gives no panel for %s, whatever its field says',
    (_name, type, retentionCategory) => {
      expect(
        postInterventionErrorsPanels(type, {
          retentionCategory,
          enhancementUnitLoss: true
        })
      ).toEqual([])
    }
  )

  test('gives no panel for no feature', () => {
    expect(postInterventionErrorsPanels('watercourse', undefined)).toEqual([])
  })
})

describe('postInterventionHabitatErrors', () => {
  const lossOn = (ref, retentionCategory = 'Enhanced', value = true) => ({
    ref,
    retentionCategory,
    enhancementUnitLoss: value
  })

  test('lists each Enhanced watercourse with a unit loss error, in the order the project holds them', () => {
    const r6 = lossOn('R6')
    const r2 = lossOn('R2')
    const project = {
      postIntervention: {
        watercourses: [r6, lossOn('R3', 'Enhanced', false), r2]
      }
    }

    expect(postInterventionHabitatErrors(project)).toEqual([
      { feature: r6, field: 'enhancementUnitLoss' },
      { feature: r2, field: 'enhancementUnitLoss' }
    ])
  })

  test('lists no habitat but an Enhanced watercourse, whatever its field says', () => {
    const project = {
      postIntervention: {
        watercourses: [lossOn('R1', 'Created'), lossOn('R2', 'Retained')],
        habitats: [lossOn('H1')],
        hedgerows: [lossOn('HG1')]
      },
      baseline: { watercourses: [lossOn('R9')] }
    }

    expect(postInterventionHabitatErrors(project)).toEqual([])
  })

  test.each([
    ['no project', undefined],
    ['no post-intervention document', {}],
    ['no watercourses', { postIntervention: {} }],
    [
      'watercourses that are not a list',
      { postIntervention: { watercourses: {} } }
    ]
  ])('lists none for %s', (_name, project) => {
    expect(postInterventionHabitatErrors(project)).toEqual([])
  })
})
