import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

const summary = {
  targetPercentage: { text: '10%' },
  unitsRequired: '1.67 units',
  unitDeficit: '0.03 units'
}

describe('Targets summary component', () => {
  test('renders the supplied target values', () => {
    const document = renderComponent('targets-summary', summary)

    expect(text(document, '#targets-heading')).toBe('Targets')
    expect(all(document, '.app-unit-type-summary__tile')).toHaveLength(3)
    expect(text(document, 'section')).toContain('10%')
    expect(text(document, 'section')).toContain('1.67 units')
    expect(text(document, 'section')).toContain('0.03 units')
  })

  test('renders no links', () => {
    const document = renderComponent('targets-summary', summary)

    expect(all(document, 'a')).toHaveLength(0)
  })
})
