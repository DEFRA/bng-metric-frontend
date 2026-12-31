import { postInterventionBackHref } from './navigation.js'

const projectId = 'aa0e8400-e29b-41d4-a716-446655440000'
const featureId = 'aa0e8400-e29b-41d4-a716-446655440001'
const areaList = `/projects/${projectId}/area-post-intervention`
const hedgerowList = `/projects/${projectId}/hedgerows-post-intervention`

describe('#postInterventionBackHref', () => {
  test.each([
    ['its list', 'habitat', areaList, `${areaList}#habitat-row-${featureId}`],
    [
      'its list at a tab',
      'habitat',
      `${areaList}#enhanced`,
      `${areaList}#habitat-row-${featureId}`
    ],
    [
      'a hedgerow’s list',
      'hedgerow',
      hedgerowList,
      `${hedgerowList}#habitat-row-${featureId}`
    ],
    ['another list', 'hedgerow', areaList, hedgerowList],
    ['the Flags page', 'habitat', `/projects/${projectId}/flags`, areaList],
    ['another site', 'habitat', `//example.com${areaList}`, areaList],
    ['no page', 'habitat', undefined, areaList]
  ])(
    'opened from %s, goes back to the right place',
    (_label, type, returnUrl, expected) => {
      expect(
        postInterventionBackHref(projectId, type, returnUrl, featureId)
      ).toBe(expected)
    }
  )
})
