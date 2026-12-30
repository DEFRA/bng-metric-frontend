import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

describe('Flags card component', () => {
  test('lists each flag as a plain bullet under a "Flags" title', () => {
    const document = renderComponent('flags-card', {
      flags: ['First flag.', 'Second flag.']
    })

    const card = document.querySelector('[data-testid="habitat-flags"]')
    expect(card.classList.contains('app-flags-card')).toBe(true)
    expect(text(card, ':scope > h2.govuk-heading-m').trim()).toBe('Flags')
    expect(card.getAttribute('aria-labelledby')).toBe(
      card.querySelector(':scope > h2').getAttribute('id')
    )
    expect(
      all(card, ':scope > ul.govuk-list--bullet li').map((el) =>
        el.textContent.trim()
      )
    ).toEqual(['First flag.', 'Second flag.'])
    expect(all(card, 'a, button, input, svg, img')).toHaveLength(0)
  })

  test.each([
    ['no flags', []],
    ['flags left out', undefined]
  ])('renders nothing for %s', (_name, flags) => {
    const document = renderComponent('flags-card', { flags })

    expect(all(document, '[data-testid="habitat-flags"]')).toHaveLength(0)
  })
})
