import {
  habitatRowHref,
  habitatRowReturnHref,
  isListHref
} from './habitat-details-return.js'

const listHref = '/projects/p-1/area-baseline'
const featureId = 'aa0e8400-e29b-41d4-a716-446655440001'
const rowHref = `${listHref}#habitat-row-${featureId}`

describe('#habitatDetailsReturn - back to the habitat’s row', () => {
  test('names the habitat’s row on its list by the habitat’s id', () => {
    expect(habitatRowHref(listHref, featureId)).toBe(rowHref)
  })

  test.each([
    ['the list', listHref, true],
    ['the list at a tab', `${listHref}#created`, true],
    ['the list at another row', `${listHref}#habitat-row-other`, true],
    ['another list', '/projects/p-1/hedgerows-baseline', false],
    ['another project’s list', '/projects/p-2/area-baseline', false],
    ['a page under the list', `${listHref}/more`, false],
    ['no page', null, false],
    ['an empty page', '', false]
  ])('knows whether %s is the list', (_label, href, expected) => {
    expect(isListHref(href, listHref)).toBe(expected)
  })

  test.each([
    ['the list', listHref, rowHref],
    ['the list at a tab', `${listHref}#created`, rowHref],
    ['the Flags page', '/projects/p-1/flags', '/projects/p-1/flags'],
    [
      'a post-intervention habitat’s details',
      '/post-intervention-habitat-details?featureId=f&projectId=p-1',
      '/post-intervention-habitat-details?featureId=f&projectId=p-1'
    ],
    ['no page', null, null]
  ])('goes back from %s to %s', (_label, href, expected) => {
    expect(habitatRowReturnHref(href, listHref, featureId)).toBe(expected)
  })
})
