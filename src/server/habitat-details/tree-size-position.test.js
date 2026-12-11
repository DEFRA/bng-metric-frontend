import { describe, expect, test } from 'vitest'

import { renderTemplate } from '../test-helpers/render-template.js'

// A tree's size class sits between its intervention and its size on every
// read-only post-intervention page: a Retained tree's (BMD-1129 AC7), and an
// Enhanced or read-only Created tree's (AC6).
describe('post-intervention read-only tree pages', () => {
  const tree = {
    heading: 'Habitat T1',
    sizeLabel: 'Size (hectares)',
    interventionDisplay: 'Retained',
    sizeDisplay: '0.0163',
    treeSizeDisplay: 'Medium',
    showTreeRows: true,
    showTreeCountRow: false
  }

  test.each([
    ['a Retained tree', 'habitat-details/pi-habitat-details.njk'],
    [
      'an Enhanced or read-only Created tree',
      'habitat-details/pi-habitat-details-enhanced.njk'
    ]
  ])(
    'shows %s’s size class between its intervention and its size, and no number of trees',
    (_label, template) => {
      const html = renderTemplate(template, tree)

      const at = (text) => html.indexOf(text)
      expect(at('Tree size')).toBeGreaterThan(at('Intervention'))
      expect(at('Tree size')).toBeLessThan(at('Size (hectares)'))
      expect(html).not.toContain('Number of trees')
    }
  )

  test('shows no tree size on an area habitat’s page', () => {
    const html = renderTemplate('habitat-details/pi-habitat-details.njk', {
      ...tree,
      showTreeRows: false
    })

    expect(html).not.toContain('Tree size')
  })
})
