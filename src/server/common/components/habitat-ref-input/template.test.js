import { renderComponent } from '../../test-helpers/component-helpers.js'
import { all, text } from '../../../test-helpers/parse-html.js'

describe('Habitat reference input component', () => {
  test('renders a labelled input holding the reference, limited in length', () => {
    const document = renderComponent('habitat-ref-input', {
      id: 'habitatRef',
      value: 'A1',
      maxLength: 100
    })

    expect(text(document, 'label[for="habitatRef"]').trim()).toBe(
      'Habitat reference'
    )
    const input = document.querySelector('input#habitatRef')
    expect(input.getAttribute('name')).toBe('habitatRef')
    expect(input.getAttribute('value')).toBe('A1')
    expect(input.getAttribute('maxlength')).toBe('100')
    expect(input.getAttribute('spellcheck')).toBe('false')
    expect(
      all(document, '.govuk-form-group').some((el) =>
        el.classList.contains('app-stacked-fields__item')
      )
    ).toBe(true)
    expect(all(document, '.govuk-error-message')).toHaveLength(0)
  })

  test('shows the inline error', () => {
    const document = renderComponent('habitat-ref-input', {
      id: 'habitatRef',
      value: ' ',
      maxLength: 100,
      error: { text: 'Enter a valid habitat reference.' }
    })

    expect(text(document, '#habitatRef-error')).toContain(
      'Enter a valid habitat reference.'
    )
    expect(
      document
        .querySelector('input#habitatRef')
        .classList.contains('govuk-input--error')
    ).toBe(true)
  })
})
