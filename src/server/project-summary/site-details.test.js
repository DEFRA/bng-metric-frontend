import { buildSiteDetails } from './site-details.js'

function projectWithSiteSize(totalSquareMetres) {
  return {
    baseline: { habitatSizes: { site: { totalSquareMetres } } }
  }
}

describe('buildSiteDetails', () => {
  test('gives the statutory target as a percentage', () => {
    expect(buildSiteDetails(projectWithSiteSize(12300)).targetPercentage).toBe(
      '10%'
    )
  })

  test('gives the red line boundary area in hectares to 2 dp', () => {
    expect(
      buildSiteDetails(projectWithSiteSize(12345)).redLineBoundaryArea
    ).toBe('1.23ha')
  })

  test('takes the area from the baseline, not the post intervention', () => {
    const project = {
      ...projectWithSiteSize(12300),
      postIntervention: {
        habitatSizes: { site: { totalSquareMetres: 45600 } }
      }
    }

    expect(buildSiteDetails(project).redLineBoundaryArea).toBe('1.23ha')
  })

  test.each([
    ['no project', undefined],
    ['no stored sizes', { baseline: {} }],
    ['no site size', { baseline: { habitatSizes: {} } }],
    ['a site size that is not a number', projectWithSiteSize(null)]
  ])('shows N/A for the area with %s', (_, project) => {
    expect(buildSiteDetails(project).redLineBoundaryArea).toBe('N/A')
  })
})
