import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

describe('Heading Component', () => {
  let document

  describe('With callBlock', () => {
    beforeEach(() => {
      document = renderComponent(
        'heading',
        { text: 'Title' },
        '<p>Extra content</p>'
      )
    })

    test('Should render with call block content', () => {
      expect(all(document, '[data-testid="app-heading"]')).toHaveLength(1)
    })
  })

  describe('With caption', () => {
    beforeEach(() => {
      document = renderComponent('heading', {
        text: 'Services',
        caption: 'A page showing available services'
      })
    })

    test('Should render app heading component', () => {
      expect(all(document, '[data-testid="app-heading"]')).toHaveLength(1)
    })

    test('Should contain expected heading', () => {
      expect(text(document, '[data-testid="app-heading-title"]').trim()).toBe(
        'Services'
      )
    })

    test('Should have expected heading caption', () => {
      expect(text(document, '[data-testid="app-heading-caption"]').trim()).toBe(
        'A page showing available services'
      )
    })
  })
})
