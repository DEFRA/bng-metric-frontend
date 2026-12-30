import { pageErrorText } from '../common/error-text/error-text.js'
import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { renderTemplate } from '../test-helpers/render-template.js'

const render = (context) =>
  parseHtml(renderTemplate('auth/signed-out.njk', context))

describe('signed out page', () => {
  test('shows the heading and paragraphs it is given, not words of its own', () => {
    const document = render({
      pageTitle: 'A tab',
      heading: 'A heading',
      body: [
        { before: 'A first line.' },
        {
          before: 'Go ',
          link: { text: 'somewhere', href: '/somewhere' },
          after: ' now.'
        }
      ]
    })

    expect(text(document, 'h1').trim()).toBe('A heading')
    expect(text(document, '[data-testid="signed-out-body"]').trim()).toBe(
      'A first line.'
    )
    expect(text(document, '.govuk-body a.govuk-link')).toBe('somewhere')
    expect(
      document.querySelector('.govuk-body a.govuk-link').getAttribute('href')
    ).toBe('/somewhere')
    expect(all(document, '.govuk-body')[1].textContent.trim()).toBe(
      'Go somewhere now.'
    )
    expect(document.documentElement.outerHTML).not.toContain(
      'BNG metric service'
    )
  })

  test("shows error-text.yaml's words, with a link back to the home page", () => {
    const page = pageErrorText('signedOut')
    const document = render({
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body
    })

    expect(text(document, 'h1').trim()).toBe('You have been signed out')
    expect(text(document, '[data-testid="signed-out-body"]').trim()).toBe(
      'You have been signed out of the BNG metric service.'
    )
    expect(text(document, '.govuk-body a.govuk-link')).toBe(
      'Return to the home page'
    )
    expect(
      document.querySelector('.govuk-body a.govuk-link').getAttribute('href')
    ).toBe('/')
  })
})
