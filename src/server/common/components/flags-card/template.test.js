import { renderComponent } from '../../test-helpers/component-helpers.js'

describe('Flags card component', () => {
  test('lists each flag as a plain bullet under a "Flags" title', () => {
    const $component = renderComponent('flags-card', {
      flags: ['First flag.', 'Second flag.']
    })

    const $card = $component('[data-testid="habitat-flags"]')
    expect($card.hasClass('app-flags-card')).toBe(true)
    expect($card.find('> h2.govuk-heading-m').text().trim()).toBe('Flags')
    expect($card.attr('aria-labelledby')).toBe($card.find('> h2').attr('id'))
    expect(
      $card
        .find('> ul.govuk-list--bullet li')
        .map((_i, el) => $component(el).text().trim())
        .get()
    ).toEqual(['First flag.', 'Second flag.'])
    expect($card.find('a, button, input, svg, img')).toHaveLength(0)
  })

  test.each([
    ['no flags', []],
    ['flags left out', undefined]
  ])('renders nothing for %s', (_name, flags) => {
    const $component = renderComponent('flags-card', { flags })

    expect($component('[data-testid="habitat-flags"]')).toHaveLength(0)
  })
})
