import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

const PANEL = '[data-testid="habitat-errors"]'

describe('Errors card component', () => {
  test('lists each error as a plain bullet under its heading, drawn as the Flags panel with a red bar', () => {
    const document = renderComponent('errors-card', {
      panels: [
        {
          heading: 'Invalid enhancement',
          errors: ['First error.', 'Second error.']
        }
      ]
    })

    const cards = all(document, PANEL)
    expect(cards).toHaveLength(1)
    const [card] = cards
    expect(card.classList.contains('app-flags-card')).toBe(true)
    expect(card.classList.contains('app-flags-card--error')).toBe(true)
    expect(text(card, ':scope > h2.govuk-heading-m').trim()).toBe(
      'Invalid enhancement'
    )
    expect(card.getAttribute('aria-labelledby')).toBe(
      card.querySelector(':scope > h2').getAttribute('id')
    )
    expect(
      all(card, ':scope > ul.govuk-list--bullet li').map((el) =>
        el.textContent.trim()
      )
    ).toEqual(['First error.', 'Second error.'])
    expect(all(card, 'a, button, input, svg, img')).toHaveLength(0)
  })

  test('draws a panel for each heading, in order, each labelled by its own heading', () => {
    const document = renderComponent('errors-card', {
      panels: [
        { heading: 'Invalid enhancement', errors: ['First error.'] },
        { heading: 'Another problem', errors: ['Second error.'] }
      ]
    })

    const cards = all(document, PANEL)
    expect(cards.map((el) => text(el, ':scope > h2').trim())).toEqual([
      'Invalid enhancement',
      'Another problem'
    ])
    expect(cards.map((el) => text(el, 'li').trim())).toEqual([
      'First error.',
      'Second error.'
    ])
    const ids = cards.map((el) =>
      el.querySelector(':scope > h2').getAttribute('id')
    )
    expect(new Set(ids).size).toBe(2)
    cards.forEach((el) => {
      expect(el.getAttribute('aria-labelledby')).toBe(
        el.querySelector(':scope > h2').getAttribute('id')
      )
    })
  })

  test('draws no panel for a heading with no errors', () => {
    const document = renderComponent('errors-card', {
      panels: [
        { heading: 'Empty', errors: [] },
        { heading: 'Invalid enhancement', errors: ['An error.'] }
      ]
    })

    expect(all(document, PANEL)).toHaveLength(1)
    expect(text(document, `${PANEL} > h2`).trim()).toBe('Invalid enhancement')
  })

  test.each([
    ['no panels', { panels: [] }],
    ['panels left out', {}],
    ['no params given', undefined]
  ])('renders nothing for %s', (_name, params) => {
    const document = renderComponent('errors-card', params)

    expect(all(document, PANEL)).toHaveLength(0)
  })
})
