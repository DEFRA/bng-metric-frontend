import { renderComponent } from '../../test-helpers/component-helpers.js'

describe('Errors card component', () => {
  test('lists each error as a plain bullet under its heading, drawn as the Flags panel with a red bar', () => {
    const $component = renderComponent('errors-card', {
      heading: 'Errors',
      errors: ['First error.', 'Second error.']
    })

    const $card = $component('[data-testid="habitat-errors"]')
    expect($card.hasClass('app-flags-card')).toBe(true)
    expect($card.hasClass('app-flags-card--error')).toBe(true)
    expect($card.find('> h2.govuk-heading-m').text().trim()).toBe('Errors')
    expect($card.attr('aria-labelledby')).toBe($card.find('> h2').attr('id'))
    expect(
      $card
        .find('> ul.govuk-list--bullet li')
        .map((_i, el) => $component(el).text().trim())
        .get()
    ).toEqual(['First error.', 'Second error.'])
    expect($card.find('a, button, input, svg, img')).toHaveLength(0)
  })

  test.each([
    ['no errors', { heading: 'Errors', errors: [] }],
    ['errors left out', { heading: 'Errors' }],
    ['no panel given', undefined]
  ])('renders nothing for %s', (_name, params) => {
    const $component = renderComponent('errors-card', params)

    expect($component('[data-testid="habitat-errors"]')).toHaveLength(0)
  })
})
