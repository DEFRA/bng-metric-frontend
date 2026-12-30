import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

describe('Project navigation component', () => {
  test('renders current, linked and text-only navigation items', () => {
    const document = renderComponent('project-navigation', {
      label: 'Project sections',
      items: [
        { text: 'Summary', current: true },
        { text: 'Area habitats', href: '/areas' },
        { text: 'Hedgerows' }
      ]
    })

    expect(document.querySelector('nav').getAttribute('aria-label')).toBe(
      'Project sections'
    )
    expect(all(document, 'li')).toHaveLength(3)
    expect(text(document, '[aria-current="page"]')).toBe('Summary')
    expect(document.querySelector('a').getAttribute('href')).toBe('/areas')
    expect(all(document, 'li')[2].textContent.trim()).toBe('Hedgerows')
    expect(all(all(document, 'li')[2], 'a')).toHaveLength(0)
  })

  test('renders nested children and marks the current child', () => {
    const document = renderComponent('project-navigation', {
      label: 'Project sections',
      items: [
        { text: 'Summary', href: '/summary' },
        {
          text: 'Area habitats',
          href: '/area-summary',
          children: [{ text: 'Baseline', current: true }]
        }
      ]
    })

    expect(all(document, '.app-project-navigation__item')).toHaveLength(2)
    expect(all(document, '.app-project-navigation__child')).toHaveLength(1)
    expect(text(document, '[aria-current="page"]')).toBe('Baseline')
    expect(
      all(document, 'a')
        .filter((link) => link.textContent === 'Area habitats')[0]
        .getAttribute('href')
    ).toBe('/area-summary')
  })
})
