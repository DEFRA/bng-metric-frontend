import { load } from 'cheerio'

import { pageErrorText } from '../common/error-text/error-text.js'
import { renderTemplate } from '../test-helpers/render-template.js'

const render = (context) => load(renderTemplate('auth/signed-out.njk', context))

describe('signed out page', () => {
  test('shows the heading and paragraphs it is given, not words of its own', () => {
    const $ = render({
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

    expect($('h1').text().trim()).toBe('A heading')
    expect($('[data-testid="signed-out-body"]').text().trim()).toBe(
      'A first line.'
    )
    const link = $('.govuk-body a.govuk-link')
    expect(link.text()).toBe('somewhere')
    expect(link.attr('href')).toBe('/somewhere')
    expect($('.govuk-body').eq(1).text().trim()).toBe('Go somewhere now.')
    expect($.html()).not.toContain('BNG metric service')
  })

  test("shows error-text.yaml's words, with a link back to the home page", () => {
    const page = pageErrorText('signedOut')
    const $ = render({
      pageTitle: page.tabTitle,
      heading: page.title,
      body: page.body
    })

    expect($('h1').text().trim()).toBe('You have been signed out')
    expect($('[data-testid="signed-out-body"]').text().trim()).toBe(
      'You have been signed out of the BNG metric service.'
    )
    const link = $('.govuk-body a.govuk-link')
    expect(link.text()).toBe('Return to the home page')
    expect(link.attr('href')).toBe('/')
  })
})
