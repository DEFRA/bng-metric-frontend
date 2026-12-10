import { renderComponent } from '../../test-helpers/component-helpers.js'

const PANEL = '[data-testid="habitat-errors"]'

describe('Errors card component', () => {
  test('lists each error as a plain bullet under its heading, drawn as the Flags panel with a red bar', () => {
    const $component = renderComponent('errors-card', {
      panels: [
        {
          heading: 'Invalid enhancement',
          errors: ['First error.', 'Second error.']
        }
      ]
    })

    const $card = $component(PANEL)
    expect($card).toHaveLength(1)
    expect($card.hasClass('app-flags-card')).toBe(true)
    expect($card.hasClass('app-flags-card--error')).toBe(true)
    expect($card.find('> h2.govuk-heading-m').text().trim()).toBe(
      'Invalid enhancement'
    )
    expect($card.attr('aria-labelledby')).toBe($card.find('> h2').attr('id'))
    expect(
      $card
        .find('> ul.govuk-list--bullet li')
        .map((_i, el) => $component(el).text().trim())
        .get()
    ).toEqual(['First error.', 'Second error.'])
    expect($card.find('a, button, input, svg, img')).toHaveLength(0)
  })

  test('draws a panel for each heading, in order, each labelled by its own heading', () => {
    const $component = renderComponent('errors-card', {
      panels: [
        { heading: 'Invalid enhancement', errors: ['First error.'] },
        { heading: 'Another problem', errors: ['Second error.'] }
      ]
    })

    const $cards = $component(PANEL)
    expect(
      $cards.map((_i, el) => $component(el).find('> h2').text().trim()).get()
    ).toEqual(['Invalid enhancement', 'Another problem'])
    expect(
      $cards.map((_i, el) => $component(el).find('li').text().trim()).get()
    ).toEqual(['First error.', 'Second error.'])
    const ids = $cards
      .map((_i, el) => $component(el).find('> h2').attr('id'))
      .get()
    expect(new Set(ids).size).toBe(2)
    $cards.each((_i, el) => {
      expect($component(el).attr('aria-labelledby')).toBe(
        $component(el).find('> h2').attr('id')
      )
    })
  })

  test('draws no panel for a heading with no errors', () => {
    const $component = renderComponent('errors-card', {
      panels: [
        { heading: 'Empty', errors: [] },
        { heading: 'Invalid enhancement', errors: ['An error.'] }
      ]
    })

    expect($component(PANEL)).toHaveLength(1)
    expect($component(`${PANEL} > h2`).text().trim()).toBe(
      'Invalid enhancement'
    )
  })

  test.each([
    ['no panels', { panels: [] }],
    ['panels left out', {}],
    ['no params given', undefined]
  ])('renders nothing for %s', (_name, params) => {
    const $component = renderComponent('errors-card', params)

    expect($component(PANEL)).toHaveLength(0)
  })
})
