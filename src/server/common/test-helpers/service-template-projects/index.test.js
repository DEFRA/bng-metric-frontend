import { describe, expect, test } from 'vitest'

import { asIncomplete, serviceTemplateProject } from './index.js'

function createdFeature(layer, ref) {
  const body = serviceTemplateProject('twoStages')
  return body.project.postIntervention[layer].find(
    (feature) => feature.ref === ref
  )
}

describe('asIncomplete', () => {
  test('saves a Created watercourse as the backend saves one it cannot price, keeping what its file gave it', () => {
    const watercourse = createdFeature('watercourses', 'R005')
    const { type, condition, watercourseEncroachment, riparianEncroachment } =
      watercourse.proposed

    expect(asIncomplete(watercourse)).toBe(watercourse)

    expect(watercourse.status).toBe('Incomplete')
    expect(watercourse.units).toBeNull()
    expect(watercourse.proposed).toMatchObject({
      type,
      condition,
      watercourseEncroachment,
      riparianEncroachment,
      advanceYears: null,
      distinctiveness: null,
      timeMultiplier: null,
      waterEncroachmentMultiplier: null,
      riparianEncroachmentMultiplier: null
    })
  })

  test('adds no value an area habitat does not have, such as an encroachment multiplier', () => {
    const habitat = createdFeature('habitats', 'H005')

    asIncomplete(habitat)

    expect(habitat.status).toBe('Incomplete')
    expect(habitat.proposed.difficultyMultiplier).toBeNull()
    expect(habitat.proposed).not.toHaveProperty('waterEncroachmentMultiplier')
    expect(habitat.proposed).not.toHaveProperty(
      'riparianEncroachmentMultiplier'
    )
  })

  test('leaves the fixture itself as it was', () => {
    asIncomplete(createdFeature('watercourses', 'R005'))

    expect(createdFeature('watercourses', 'R005').status).toBe('Complete')
  })
})
