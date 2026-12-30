import { describe, expect, test } from 'vitest'

import { asIncomplete, serviceTemplateProject } from './index.js'

function postInterventionFeature(name, layer, ref) {
  const body = serviceTemplateProject(name)
  return body.project.postIntervention[layer].find(
    (feature) => feature.ref === ref
  )
}

describe('asIncomplete', () => {
  // watercourse-advance-incomplete.json holds a real Incomplete save of R005,
  // a Created watercourse the backend could not price. The default site's
  // R005 is Complete: made Incomplete, it must take the same shape.
  test('gives a Created watercourse the shape of the backend’s own Incomplete save', () => {
    const saved = postInterventionFeature(
      'watercourseAdvanceIncomplete',
      'watercourses',
      'R005'
    )
    const watercourse = postInterventionFeature(
      'twoStages',
      'watercourses',
      'R005'
    )
    expect(saved.status).toBe('Incomplete')
    expect(watercourse.status).toBe('Complete')

    expect(asIncomplete(watercourse)).toBe(watercourse)

    expect(watercourse.status).toBe('Incomplete')
    expect(watercourse.units).toBeNull()
    expect(Object.keys(watercourse.proposed).sort()).toEqual(
      Object.keys(saved.proposed).sort()
    )
    for (const [key, value] of Object.entries(saved.proposed)) {
      if (value === null && key !== 'advanceYears') {
        expect(watercourse.proposed[key], key).toBeNull()
      }
    }
  })

  test('keeps what the file gave the feature, its advance and delay included', () => {
    const watercourse = postInterventionFeature(
      'twoStages',
      'watercourses',
      'R005'
    )
    const { type, condition, advanceYears, delayYears } = watercourse.proposed

    asIncomplete(watercourse)

    expect(watercourse.proposed).toMatchObject({
      type,
      condition,
      advanceYears,
      delayYears
    })
  })

  test('adds no value a feature does not have, such as an area habitat’s encroachment multiplier', () => {
    const habitat = postInterventionFeature('twoStages', 'habitats', 'H005')
    const keys = Object.keys(habitat.proposed)

    asIncomplete(habitat)

    expect(habitat.status).toBe('Incomplete')
    expect(habitat.proposed.difficultyMultiplier).toBeNull()
    expect(
      Object.keys(habitat.proposed).every((key) => keys.includes(key))
    ).toBe(true)
  })

  test('leaves the fixture itself as it was', () => {
    asIncomplete(postInterventionFeature('twoStages', 'watercourses', 'R005'))

    expect(
      postInterventionFeature('twoStages', 'watercourses', 'R005').status
    ).toBe('Complete')
  })
})
