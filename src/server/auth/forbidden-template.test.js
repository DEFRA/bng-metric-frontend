import { all, parseHtml, text } from '../test-helpers/parse-html.js'
import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

describe('access denied page', () => {
  const page = pageErrorText('accessDenied')
  const document = parseHtml(
    renderTemplate('auth/forbidden.njk', {
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body
    })
  )

  test("shows error-text.yaml's paragraphs, the first marked for tests", () => {
    expect(text(document, '[data-testid="forbidden-body"]').trim()).toBe(
      'You do not have permission to view this page.'
    )
    expect(all(document, '.govuk-body')[1].textContent).toContain(
      'approved BNG completer role'
    )
  })

  test('links back to the home page', () => {
    expect(text(document, '.govuk-body a.govuk-link')).toBe(
      'Return to the home page'
    )
    expect(
      document.querySelector('.govuk-body a.govuk-link').getAttribute('href')
    ).toBe('/')
  })
})
